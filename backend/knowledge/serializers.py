from typing import cast

from django.contrib.contenttypes.models import ContentType
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from accounts.models import User
from files.models import StoredFile
from files.serializers import StoredFileSerializer

from . import relationships, services
from . import visibility as visibility_rules
from .models import (
    Answer,
    Article,
    ArticleAttachment,
    ArticleRevision,
    Bookmark,
    Category,
    Collection,
    CollectionItem,
    Component,
    ComponentAttachment,
    ComponentCategory,
    Document,
    Failure,
    FailureAttachment,
    KnowledgeRelation,
    Project,
    ProjectAttachment,
    Question,
    QuestionAttachment,
    RestrictedAccessGrant,
    ShareLink,
    Sop,
    SopAttachment,
    StorageLocation,
    Tag,
    Test,
    TestAttachment,
)
from .search import plain_text_excerpt

# Every real relatable content type, shared by the relation, access-grant and bookmark
# serializers so a new type is added in one place.
RELATABLE_TYPE_CHOICES = ["article", "question", "project", "component", "failure", "sop", "test", "document"]


class OrgScopedPrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """PrimaryKeyRelatedField that resolves ids only within the requesting user's organization;
    another tenant's id gets the same "does not exist" error as a made-up one. With
    `visibility_model_name` it also hides RESTRICTED rows the requester can't see.
    Needs context["request"]; without it nothing resolves (fails closed)."""

    def __init__(self, *, visibility_model_name: str | None = None, **kwargs):
        self.visibility_model_name = visibility_model_name
        super().__init__(**kwargs)

    def get_queryset(self):
        queryset = super().get_queryset()
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return queryset.none()
        queryset = queryset.filter(organization=request.user.organization)
        if self.visibility_model_name:
            queryset = visibility_rules.exclude_inaccessible(
                queryset, request.user, queryset.model, self.visibility_model_name
            )
        return queryset

    def to_internal_value(self, data):
        # Re-submitting an item's *existing* link unchanged is always allowed,
        # even to a RESTRICTED row the editor can't see - edit forms send
        # every field back, and failing the whole save over a link the
        # editor never touched would lock them out of editing the item.
        instance = getattr(self.root, "instance", None)
        if self.visibility_model_name and instance is not None:
            current = getattr(instance, self.source, None)
            if current is not None and str(current.pk) == str(data):
                return current
        return super().to_internal_value(data)


EMAIL_VISIBILITY_BYPASS_PERMISSION = "user.manage"


def visible_email(serializer: serializers.Serializer, user: User) -> str | None:
    """`user`'s email if the viewer may see it: always when the user opted in
    (User.email_visible), otherwise only to the user or a user.manage holder. Without
    context["request"] only opted-in emails show (fails closed). The user.manage check is
    cached on the request since a list can serialize dozens of authors."""
    if user.email_visible:
        return user.email
    request = serializer.context.get("request")
    viewer = getattr(request, "user", None)
    if viewer is None or not viewer.is_authenticated:
        return None
    if viewer.pk == user.pk:
        return user.email
    if not hasattr(request, "_can_see_all_emails"):
        request._can_see_all_emails = viewer.has_permission(EMAIL_VISIBILITY_BYPASS_PERMISSION)
    return user.email if request._can_see_all_emails else None


class AuthorSerializer(serializers.ModelSerializer):
    """Minimal - deliberately NOT accounts.UserSerializer, which also exposes
    roles/permissions. Every article/question reader would otherwise see
    every author's full permission set, since article.read is granted to
    every seeded role including Guest. Same reasoning for email: null unless
    visible_email allows it."""

    profile_picture = StoredFileSerializer(read_only=True)
    email = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "first_name", "last_name", "email", "title", "username", "profile_picture"]

    def get_email(self, obj: User) -> str | None:
        return visible_email(self, obj)


class UserProfileSerializer(serializers.ModelSerializer):
    """Public-safe profile for a user's contributions page: AuthorSerializer's minimal fields
    (never roles/permissions) plus date_joined, contribution counts, and the weighted
    leaderboard score/rank per time window (see scoring.py, services.period_since), all
    computed by the view and passed in via context."""

    profile_picture = StoredFileSerializer(read_only=True)
    email = serializers.SerializerMethodField()
    stats = serializers.SerializerMethodField()
    # {"month": {"score": int, "rank": int|None}, "year": {...}, "all": {...}} -
    # see UserProfileView.get.
    periods = serializers.SerializerMethodField()
    total_members = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "first_name",
            "last_name",
            "email",
            "title",
            "username",
            "profile_picture",
            "date_joined",
            "stats",
            "periods",
            "total_members",
        ]

    def get_email(self, obj: User) -> str | None:
        return visible_email(self, obj)

    def get_stats(self, obj: User) -> dict:
        return self.context["stats"]

    def get_periods(self, obj: User) -> dict:
        return self.context["periods"]

    def get_total_members(self, obj: User) -> int:
        return self.context["total_members"]


class LeaderboardEntrySerializer(serializers.Serializer):
    """One row of GET /knowledge/leaderboard/ - `user` is a plain dict
    ({"user": <User>, "score": <int>}) built by services.leaderboard_for,
    not a model instance, so this is a plain Serializer, not a ModelSerializer."""

    user = AuthorSerializer(read_only=True)
    score = serializers.IntegerField(read_only=True)


class ContributorsMixin:
    """get_contributors for a `contributors` SerializerMethodField that each *DetailSerializer
    declares itself (DRF only collects declared fields from Meta-bearing bases). Returns
    distinct authors of the object's {type}.create/{type}.update AuditLog entries via
    services.contributors_for."""

    def get_contributors(self, obj) -> list:
        model_name = obj.__class__.__name__.lower()
        return AuthorSerializer(services.contributors_for(model_name, obj), many=True, context=self.context).data


class RestrictedAccessMixin:
    """get_restricted_to for a `restricted_to` SerializerMethodField each *DetailSerializer
    declares itself (same DRF reason as ContributorsMixin). Lists users explicitly granted
    access; returned as an empty list when not RESTRICTED so the frontend needs no
    conditional."""

    def get_restricted_to(self, obj) -> list:
        grants = RestrictedAccessGrant.objects.filter(
            content_type=ContentType.objects.get_for_model(type(obj)), object_id=obj.pk
        ).select_related("granted_user")
        return [
            {"grant_id": str(grant.id), "user": AuthorSerializer(grant.granted_user, context=self.context).data}
            for grant in grants
        ]


class CollectionsContextMixin:
    """get_collections for a `collections` SerializerMethodField each
    *DetailSerializer declares itself (same DRF reason as ContributorsMixin):
    every visible collection this item belongs to, with its position and
    prev/next neighbors - see services.collections_context_for."""

    def get_collections(self, obj) -> list:
        request = self.context.get("request")
        viewer = getattr(request, "user", None)
        if viewer is None or not viewer.is_authenticated:
            return []  # fails closed, like every other viewer-scoped block
        return services.collections_context_for(obj, viewer)


class BookmarkMixin:
    """get_bookmark_id backing a `bookmark_id` SerializerMethodField each
    *DetailSerializer below declares directly. None when the caller isn't
    authenticated or hasn't bookmarked this item; otherwise the Bookmark's
    own id, so the frontend can delete it directly without a lookup."""

    def get_bookmark_id(self, obj) -> str | None:
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return None
        bookmark = Bookmark.objects.filter(
            user=request.user,
            content_type=ContentType.objects.get_for_model(type(obj)),
            object_id=obj.pk,
        ).first()
        return str(bookmark.id) if bookmark else None


class CreationRelationSerializer(serializers.Serializer):
    """One entry of a create request's `relations` list - same shape as
    CreateRelationSerializer minus the source, which is the item being
    created."""

    target_type = serializers.ChoiceField(choices=RELATABLE_TYPE_CHOICES)
    target_id = serializers.UUIDField()
    relation_type = serializers.CharField(default="RELATED")


class CreationExtrasMixin(serializers.Serializer):
    """Create-only extras every relatable type's write serializer accepts (see
    services.create_with_links). Silently dropped on PATCH, where related content is managed
    through the relations endpoints. Types without their own `project` FK also declare
    `project_id` with source="link_project" (see ProjectLinkMixin)."""

    relations = serializers.ListField(child=CreationRelationSerializer(), required=False, write_only=True)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if self.instance is not None:
            attrs.pop("relations", None)
            attrs.pop("link_project", None)
        return attrs


class ProjectLinkMixin(CreationExtrasMixin):
    """For types linked to a project by a relation rather than an FK - the
    project picked on the creation form becomes a Project-->item relation."""

    project_id = OrgScopedPrimaryKeyRelatedField(
        source="link_project",
        queryset=Project.objects.all(),
        visibility_model_name="project",
        allow_null=True,
        required=False,
        write_only=True,
    )


class CategoryRefSerializer(serializers.ModelSerializer):
    """A category nested inside another item (article, SOP, document,
    collection). No article_count: that's only shown on the category list,
    and computing it here cost one COUNT query per row of every such list."""

    class Meta:
        model = Category
        fields = ["id", "name", "slug", "description"]


class CategorySerializer(CategoryRefSerializer):
    article_count = serializers.SerializerMethodField()

    class Meta(CategoryRefSerializer.Meta):
        fields = [*CategoryRefSerializer.Meta.fields, "article_count"]

    def get_article_count(self, obj: Category) -> int:
        # CategoryListView annotates this in the same query; single-object
        # responses (create/update) fall back to counting.
        annotated = getattr(obj, "published_article_count", None)
        if annotated is not None:
            return annotated
        return obj.articles.filter(status=Article.Status.PUBLISHED).count()


class CategoryWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["name", "description"]


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name"]


class TagWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["name"]


class CollectionListSerializer(serializers.ModelSerializer):
    category = CategoryRefSerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    created_by = AuthorSerializer(read_only=True)
    # Count of *visible* items is viewer-dependent, so lists count all of them
    # for the shelf badge; detail views list the viewer-scoped items instead.
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = Collection
        fields = [
            "id",
            "title",
            "slug",
            "description",
            "mode",
            "content_scope",
            "visibility",
            "category",
            "tags",
            "created_by",
            "item_count",
            "created_at",
            "updated_at",
        ]

    def get_item_count(self, obj: Collection) -> int:
        annotated = getattr(obj, "annotated_item_count", None)  # CollectionListView annotates it
        return annotated if annotated is not None else obj.items.count()


class CollectionDetailSerializer(CollectionListSerializer):
    # Viewer-scoped: only items whose content this viewer can see, in
    # collection order - see services.collection_items_for.
    items = serializers.SerializerMethodField()

    class Meta(CollectionListSerializer.Meta):
        fields = [*CollectionListSerializer.Meta.fields, "items"]

    def get_items(self, obj: Collection) -> list:
        request = self.context.get("request")
        viewer = getattr(request, "user", None)
        if viewer is None or not viewer.is_authenticated:
            return []  # fails closed, like every other viewer-scoped block
        return services.collection_items_for(obj, viewer)


class CollectionWriteSerializer(serializers.ModelSerializer):
    category_id = OrgScopedPrimaryKeyRelatedField(
        source="category", queryset=Category.objects.all(), allow_null=True, required=False
    )
    tag_names = serializers.ListField(child=serializers.CharField(), required=False)

    class Meta:
        model = Collection
        fields = [
            "title",
            "description",
            "mode",
            "content_scope",
            "visibility",
            "category_id",
            "tag_names",
        ]


class CollectionItemSerializer(serializers.ModelSerializer):
    # "type" is the model_name key used everywhere else ('article', 'sop', ...)
    # and what the frontend routes by; content is the minimal nav summary
    # (services.content_summary).
    type = serializers.SerializerMethodField()
    content = serializers.SerializerMethodField()

    class Meta:
        model = CollectionItem
        fields = ["id", "collection_id", "type", "order", "phase_title", "note", "content", "created_at"]

    def get_type(self, obj: CollectionItem) -> str:
        return obj.content_type.model

    def get_content(self, obj: CollectionItem) -> dict | None:
        return services.content_summary(obj.content) if obj.content is not None else None


class AddCollectionItemSerializer(serializers.Serializer):
    content_type = serializers.ChoiceField(choices=RELATABLE_TYPE_CHOICES)
    object_id = serializers.UUIDField()
    order = serializers.IntegerField(min_value=0, required=False)
    phase_title = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


class UpdateCollectionItemSerializer(serializers.Serializer):
    phase_title = serializers.CharField(max_length=200, required=False, allow_blank=True)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)
    order = serializers.IntegerField(min_value=0, required=False)


class ReorderCollectionItemsSerializer(serializers.Serializer):
    item_ids = serializers.ListField(child=serializers.UUIDField(), required=True, allow_empty=False)


class ArticleRevisionSerializer(serializers.ModelSerializer):
    edited_by = AuthorSerializer(read_only=True)

    class Meta:
        model = ArticleRevision
        fields = ["id", "title", "content", "edited_by", "created_at"]


class CollectionMembershipSerializer(serializers.Serializer):
    """One collection a list/search row belongs to - see services.collection_memberships_for."""

    id = serializers.UUIDField()
    title = serializers.CharField()
    mode = serializers.ChoiceField(choices=Collection.Mode.choices)


class CollectionMembershipsListSerializer(serializers.ListSerializer):
    """Looks up the whole page's collection memberships in one query
    (services.collection_memberships_for) and hands them to each row through the
    shared context, instead of a query per row."""

    def to_representation(self, data):
        rows = list(data.all() if hasattr(data, "all") else data)
        if rows:
            request = self.context.get("request")
            viewer = getattr(request, "user", None)
            model_class = type(rows[0])
            # DRF's context is a plain dict shared with every row (typed as a read-only Mapping).
            shared_context = cast(dict, self.context)
            shared_context[f"collection_memberships:{model_class.__name__}"] = services.collection_memberships_for(
                model_class, [row.pk for row in rows], viewer
            )
        return super().to_representation(rows)


class CollectionMembershipsMixin:
    """get_collection_memberships for a `collection_memberships` SerializerMethodField: the
    series/collections a row is part of, shown next to its title in lists. Filled in batch by
    CollectionMembershipsListSerializer; a single (non-list) serialization gets []."""

    @extend_schema_field(CollectionMembershipSerializer(many=True))
    def get_collection_memberships(self, obj) -> list:
        # getattr: a mixin, so `context` comes from the serializer it's mixed into.
        context = getattr(self, "context", {})
        memberships = context.get(f"collection_memberships:{type(obj).__name__}", {})
        return memberships.get(str(obj.pk), [])


class ArticleListSerializer(CollectionMembershipsMixin, serializers.ModelSerializer):
    category = CategoryRefSerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    author = AuthorSerializer(read_only=True)
    collection_memberships = serializers.SerializerMethodField()

    class Meta:
        model = Article
        fields = [
            "id",
            "title",
            "slug",
            "excerpt",
            "status",
            "visibility",
            "category",
            "tags",
            "author",
            "created_at",
            "updated_at",
            "published_at",
            "collection_memberships",
        ]
        list_serializer_class = CollectionMembershipsListSerializer


class ArticleDetailSerializer(
    ContributorsMixin, RestrictedAccessMixin, BookmarkMixin, CollectionsContextMixin, ArticleListSerializer
):
    co_authors = AuthorSerializer(many=True, read_only=True)
    contributors = serializers.SerializerMethodField()
    restricted_to = serializers.SerializerMethodField()
    bookmark_id = serializers.SerializerMethodField()
    collections = serializers.SerializerMethodField()

    class Meta(ArticleListSerializer.Meta):
        fields = [
            *ArticleListSerializer.Meta.fields,
            "content",
            "co_authors",
            "contributors",
            "restricted_to",
            "bookmark_id",
            "collections",
        ]


class ArticleWriteSerializer(ProjectLinkMixin, serializers.ModelSerializer):
    # No `status` field - status only changes via the dedicated submit/
    # publish endpoints (see views.py), keeping the state machine single-path.
    category_id = OrgScopedPrimaryKeyRelatedField(
        source="category", queryset=Category.objects.all(), allow_null=True, required=False
    )
    tag_names = serializers.ListField(child=serializers.CharField(), required=False)
    co_author_ids = OrgScopedPrimaryKeyRelatedField(
        source="co_authors", queryset=User.objects.all(), many=True, required=False, write_only=True
    )

    class Meta:
        model = Article
        fields = [
            "title",
            "excerpt",
            "content",
            "category_id",
            "tag_names",
            "visibility",
            "co_author_ids",
            "project_id",
            "relations",
        ]


class AnswerSerializer(serializers.ModelSerializer):
    author = AuthorSerializer(read_only=True)
    is_accepted = serializers.SerializerMethodField()

    class Meta:
        model = Answer
        fields = ["id", "question_id", "body", "author", "is_accepted", "created_at", "updated_at"]

    def get_is_accepted(self, obj: Answer) -> bool:
        return obj.question.accepted_answer_id == obj.id


class AnswerWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Answer
        fields = ["body"]
        extra_kwargs = {"body": {"required": True}}


class QuestionListSerializer(serializers.ModelSerializer):
    tags = TagSerializer(many=True, read_only=True)
    author = AuthorSerializer(read_only=True)
    answer_count = serializers.SerializerMethodField()
    has_accepted_answer = serializers.SerializerMethodField()
    promoted_to_article = serializers.SerializerMethodField()

    class Meta:
        model = Question
        fields = [
            "id",
            "title",
            "status",
            "visibility",
            "tags",
            "author",
            "answer_count",
            "has_accepted_answer",
            "promoted_to_article",
            "created_at",
            "updated_at",
        ]

    def get_answer_count(self, obj: Question) -> int:
        annotated = getattr(obj, "annotated_answer_count", None)  # QuestionListView annotates it
        return annotated if annotated is not None else obj.answers.count()

    def get_has_accepted_answer(self, obj: Question) -> bool:
        return obj.accepted_answer_id is not None

    # SerializerMethodField (not PrimaryKeyRelatedField) so this stringifies
    # the UUID like every other id field - PrimaryKeyRelatedField.to_representation
    # returns the raw pk (a uuid.UUID object) unless a pk_field is set.
    def get_promoted_to_article(self, obj: Question) -> str | None:
        return str(obj.promoted_to_article_id) if obj.promoted_to_article_id else None


class QuestionDetailSerializer(ContributorsMixin, RestrictedAccessMixin, BookmarkMixin, QuestionListSerializer):
    co_authors = AuthorSerializer(many=True, read_only=True)
    answers = serializers.SerializerMethodField()
    contributors = serializers.SerializerMethodField()
    restricted_to = serializers.SerializerMethodField()
    bookmark_id = serializers.SerializerMethodField()

    class Meta(QuestionListSerializer.Meta):
        fields = [
            *QuestionListSerializer.Meta.fields,
            "body",
            "co_authors",
            "answers",
            "contributors",
            "restricted_to",
            "bookmark_id",
        ]

    def get_answers(self, obj: Question) -> list:
        # Accepted answer first, then chronological - needs obj.accepted_answer_id,
        # which lives on the parent Question, so this can't be done in AnswerSerializer.
        answers = list(obj.answers.select_related("author").all())
        answers.sort(key=lambda a: a.id != obj.accepted_answer_id)
        return AnswerSerializer(answers, many=True).data


class QuestionWriteSerializer(ProjectLinkMixin, serializers.ModelSerializer):
    tag_names = serializers.ListField(child=serializers.CharField(), required=False)
    co_author_ids = OrgScopedPrimaryKeyRelatedField(
        source="co_authors", queryset=User.objects.all(), many=True, required=False, write_only=True
    )

    class Meta:
        model = Question
        fields = ["title", "body", "tag_names", "visibility", "co_author_ids", "project_id", "relations"]


class AcceptAnswerSerializer(serializers.Serializer):
    answer_id = serializers.UUIDField(allow_null=True)


class KnowledgeRelationSerializer(serializers.ModelSerializer):
    """Renders the *other* side relative to context["viewer"] = (viewer_content_type,
    viewer_object_id), supplied by the view. `relation_label` is the direction-aware verb
    (e.g. "USES" from the source, "USED_IN" from the target; see knowledge/relationships.py),
    falling back to the stored relation_type (typically the symmetric "RELATED")."""

    other_type = serializers.SerializerMethodField()
    other_id = serializers.SerializerMethodField()
    other_title = serializers.SerializerMethodField()
    relation_label = serializers.SerializerMethodField()

    class Meta:
        model = KnowledgeRelation
        fields = ["id", "relation_type", "relation_label", "other_type", "other_id", "other_title", "created_at"]

    def _is_viewer_the_source(self, obj: KnowledgeRelation) -> bool:
        viewer_content_type, viewer_object_id = self.context["viewer"]
        return obj.source_content_type_id == viewer_content_type.id and obj.source_object_id == viewer_object_id

    def _other(self, obj: KnowledgeRelation):
        if self._is_viewer_the_source(obj):
            return obj.target_content_type, obj.target
        return obj.source_content_type, obj.source

    def get_other_type(self, obj: KnowledgeRelation) -> str:
        content_type, _ = self._other(obj)
        return content_type.model

    def get_other_id(self, obj: KnowledgeRelation) -> str | None:
        _, other = self._other(obj)
        return str(other.pk) if other else None

    def get_other_title(self, obj: KnowledgeRelation) -> str | None:
        _, other = self._other(obj)
        if other is None:
            return None
        # Article/Question/Failure/Sop use `title`; Project/Component use
        # `name` - falling back rather than renaming one set keeps each
        # model's field named what it actually is.
        return getattr(other, "title", None) or getattr(other, "name", None)

    def get_relation_label(self, obj: KnowledgeRelation) -> str:
        if obj.relation_type == relationships.GENERIC_RELATED:
            return obj.relation_type
        definition = relationships.get_definition(
            obj.relation_type, obj.source_content_type.model, obj.target_content_type.model
        )
        if definition is None:
            # Shouldn't happen if create_relation() is the only writer (it
            # only ever stores a canonical name), but stay safe rather than 500.
            return obj.relation_type
        return definition.name if self._is_viewer_the_source(obj) else definition.reverse_name


class ArticleAttachmentSerializer(serializers.ModelSerializer):
    file = StoredFileSerializer(read_only=True)
    uploaded_by = AuthorSerializer(read_only=True)

    class Meta:
        model = ArticleAttachment
        fields = ["id", "file", "uploaded_by", "created_at"]


class QuestionAttachmentSerializer(serializers.ModelSerializer):
    file = StoredFileSerializer(read_only=True)
    uploaded_by = AuthorSerializer(read_only=True)

    class Meta:
        model = QuestionAttachment
        fields = ["id", "file", "uploaded_by", "created_at"]


class AddAttachmentSerializer(serializers.Serializer):
    file_id = serializers.UUIDField()


class CreateRelationSerializer(serializers.Serializer):
    """Input for POST /knowledge/relations/ - source/target identified by
    model name (article/question) rather than a raw ContentType id, so
    clients never need to know ContentType pks."""

    source_type = serializers.ChoiceField(choices=RELATABLE_TYPE_CHOICES)
    source_id = serializers.UUIDField()
    target_type = serializers.ChoiceField(choices=RELATABLE_TYPE_CHOICES)
    target_id = serializers.UUIDField()
    # Validated against the relationship registry in services.create_relation
    # (not here - that needs source_type/target_type together, which isn't
    # available at the single-field validation stage) rather than a fixed
    # ChoiceField, since which verbs are valid depends on the type pair.
    relation_type = serializers.CharField(default="RELATED")


class UpdateRelationSerializer(serializers.Serializer):
    """Input for PATCH /knowledge/relations/<id>/ - `from_type`/`from_id` name
    whichever end the caller is viewing it from, so `relation_type` can be
    either a forward or a reverse verb (see services.update_relation)."""

    from_type = serializers.ChoiceField(choices=RELATABLE_TYPE_CHOICES)
    from_id = serializers.UUIDField()
    relation_type = serializers.CharField()


class AccessGrantSerializer(serializers.ModelSerializer):
    granted_user = AuthorSerializer(read_only=True)

    class Meta:
        model = RestrictedAccessGrant
        fields = ["id", "granted_user", "created_at"]


class CreateAccessGrantSerializer(serializers.Serializer):
    content_type = serializers.ChoiceField(choices=RELATABLE_TYPE_CHOICES)
    object_id = serializers.UUIDField()
    user_id = serializers.UUIDField()


class BookmarkSerializer(serializers.ModelSerializer):
    type = serializers.SerializerMethodField()
    title = serializers.SerializerMethodField()

    class Meta:
        model = Bookmark
        fields = ["id", "type", "object_id", "title", "created_at"]

    def get_type(self, obj: Bookmark) -> str:
        return obj.content_type.model

    def get_title(self, obj: Bookmark) -> str | None:
        target = obj.target
        if target is None:
            return None
        return getattr(target, "title", None) or getattr(target, "name", None)


class CreateBookmarkSerializer(serializers.Serializer):
    content_type = serializers.ChoiceField(choices=RELATABLE_TYPE_CHOICES)
    object_id = serializers.UUIDField()


# --- Engineering domain ----------------------------------------------------


class HideTrashedMixin:
    """For a serializer nested under another object's FK (a failure's project,
    a test's project, ...): a target in the trash renders as null, the same as
    an unset link, rather than as a link to a page that 404s. It's restored
    in place when the target comes back."""

    def to_representation(self, instance):
        if getattr(instance, "deleted_at", None) is not None:
            return None
        return super().to_representation(instance)


class ProjectListSerializer(HideTrashedMixin, serializers.ModelSerializer):
    tags = TagSerializer(many=True, read_only=True)
    created_by = AuthorSerializer(read_only=True)
    # Plain-text snippet of the markdown description for list cards - derived
    # in Python from the already-loaded row, so no extra query (this
    # serializer is also nested inside failure/test payloads).
    excerpt = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = ["id", "name", "status", "visibility", "tags", "created_by", "created_at", "updated_at", "excerpt"]

    def get_excerpt(self, obj: Project) -> str:
        return plain_text_excerpt(obj.description, limit=180)


# How many collaborator avatars a project card gets; the rest become "+N" via collaborator_count.
PROJECT_CARD_COLLABORATOR_LIMIT = 5


class ProjectCardListSerializer(serializers.ListSerializer):
    """Works out every card's extras for the whole page at once
    (services.project_card_details_for) and hands them to the child serializer
    through the shared context, instead of a few queries per card."""

    def to_representation(self, data):
        projects = list(data.all() if hasattr(data, "all") else data)
        request = self.context.get("request")
        viewer = getattr(request, "user", None)
        self.context["card_details"] = (
            services.project_card_details_for(projects, viewer) if viewer and viewer.is_authenticated else {}
        )
        return super().to_representation(projects)


class ProjectCardSerializer(ProjectListSerializer):
    """The projects list page's rows: ProjectListSerializer plus linked
    test/failure counts and the people who worked on it - see
    services.project_card_details_for for exactly who counts and why
    everything is visibility-filtered for the viewer."""

    test_count = serializers.SerializerMethodField()
    failure_count = serializers.SerializerMethodField()
    collaborators = serializers.SerializerMethodField()
    collaborator_count = serializers.SerializerMethodField()

    class Meta(ProjectListSerializer.Meta):
        fields = [
            *ProjectListSerializer.Meta.fields,
            "test_count",
            "failure_count",
            "collaborators",
            "collaborator_count",
        ]
        list_serializer_class = ProjectCardListSerializer

    def _details(self, obj: Project) -> dict:
        return self.context.get("card_details", {}).get(obj.id, {})

    def get_test_count(self, obj: Project) -> int:
        return self._details(obj).get("test_count", 0)

    def get_failure_count(self, obj: Project) -> int:
        return self._details(obj).get("failure_count", 0)

    @extend_schema_field(AuthorSerializer(many=True))
    def get_collaborators(self, obj: Project) -> list:
        users = self._details(obj).get("collaborators", [])[:PROJECT_CARD_COLLABORATOR_LIMIT]
        return AuthorSerializer(users, many=True, context=self.context).data

    def get_collaborator_count(self, obj: Project) -> int:
        return len(self._details(obj).get("collaborators", []))


class ProjectDetailSerializer(ContributorsMixin, RestrictedAccessMixin, BookmarkMixin, ProjectListSerializer):
    contributors = serializers.SerializerMethodField()
    restricted_to = serializers.SerializerMethodField()
    bookmark_id = serializers.SerializerMethodField()

    class Meta(ProjectListSerializer.Meta):
        fields = [
            *ProjectListSerializer.Meta.fields,
            "description",
            "contributors",
            "restricted_to",
            "bookmark_id",
        ]


class ProjectWriteSerializer(CreationExtrasMixin, serializers.ModelSerializer):
    tag_names = serializers.ListField(child=serializers.CharField(), required=False)

    class Meta:
        model = Project
        fields = ["name", "description", "status", "visibility", "tag_names", "relations"]


class ComponentCategorySerializer(serializers.ModelSerializer):
    # Annotated by the list view (see views.ComponentCategoryListView) to
    # avoid a count query per row; falls back to counting for a single object.
    component_count = serializers.SerializerMethodField()

    class Meta:
        model = ComponentCategory
        fields = ["id", "name", "slug", "description", "component_count"]

    def get_component_count(self, obj: ComponentCategory) -> int:
        count = getattr(obj, "component_count", None)
        return obj.components.count() if count is None else count


class ComponentCategoryWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = ComponentCategory
        fields = ["name", "description"]


class ComponentCategoryRefSerializer(serializers.ModelSerializer):
    """What a component embeds - no count, so listing components never
    triggers a per-row count query."""

    class Meta:
        model = ComponentCategory
        fields = ["id", "name", "slug"]


class StorageLocationSerializer(serializers.ModelSerializer):
    component_count = serializers.SerializerMethodField()

    class Meta:
        model = StorageLocation
        fields = ["id", "name", "description", "component_count"]

    def get_component_count(self, obj: StorageLocation) -> int:
        count = getattr(obj, "component_count", None)
        return obj.components.count() if count is None else count


class StorageLocationWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = StorageLocation
        fields = ["name", "description"]


class StorageLocationRefSerializer(serializers.ModelSerializer):
    class Meta:
        model = StorageLocation
        fields = ["id", "name"]


class ComponentListSerializer(HideTrashedMixin, serializers.ModelSerializer):
    category = ComponentCategoryRefSerializer(read_only=True)
    location = StorageLocationRefSerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    created_by = AuthorSerializer(read_only=True)
    updated_by = AuthorSerializer(read_only=True)
    photo = StoredFileSerializer(read_only=True)

    class Meta:
        model = Component
        fields = [
            "id",
            "name",
            "category",
            "photo",
            "manufacturer",
            "part_number",
            "link",
            "quantity_available",
            "status",
            "inventory_type",
            "location",
            "unit",
            "condition",
            "stock_status",
            "min_quantity",
            "specifications",
            "visibility",
            "tags",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
        ]


class ComponentDetailSerializer(ContributorsMixin, RestrictedAccessMixin, BookmarkMixin, ComponentListSerializer):
    contributors = serializers.SerializerMethodField()
    restricted_to = serializers.SerializerMethodField()
    bookmark_id = serializers.SerializerMethodField()

    class Meta(ComponentListSerializer.Meta):
        fields = [
            *ComponentListSerializer.Meta.fields,
            "summary",
            "inventory_notes",
            "contributors",
            "restricted_to",
            "bookmark_id",
        ]


class ComponentWriteSerializer(ProjectLinkMixin, serializers.ModelSerializer):
    category_id = OrgScopedPrimaryKeyRelatedField(
        source="category", queryset=ComponentCategory.objects.all(), allow_null=True, required=False
    )
    # Same two-phase "upload via files.upload, then attach by id" flow as
    # accounts.MeUpdateSerializer.profile_picture_id - see
    # validate_photo_id below for the matching org-ownership check.
    photo_id = OrgScopedPrimaryKeyRelatedField(
        source="photo", queryset=StoredFile.objects.all(), allow_null=True, required=False
    )
    # By name, not id: typing a place that doesn't exist yet creates it (see
    # services._resolve_location_name); "" clears it.
    location_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    tag_names = serializers.ListField(child=serializers.CharField(), required=False)

    class Meta:
        model = Component
        fields = [
            "name",
            "category_id",
            "photo_id",
            "manufacturer",
            "part_number",
            "link",
            "quantity_available",
            "status",
            "inventory_type",
            "location_name",
            "unit",
            "condition",
            # "" = derive it from the quantity (see services.derive_stock_status).
            "stock_status",
            "min_quantity",
            "inventory_notes",
            "summary",
            "specifications",
            "visibility",
            "tag_names",
            "project_id",
            "relations",
        ]

    def validate_specifications(self, value):
        if not isinstance(value, list) or not all(
            isinstance(row, dict) and {"label", "value"} <= row.keys() for row in value
        ):
            raise serializers.ValidationError("specifications must be a list of {label, value} objects.")
        return value

    def validate_category_id(self, value):
        if value is not None and value.organization_id != self.context["request"].user.organization_id:
            raise serializers.ValidationError("That category doesn't belong to your organization.")
        return value

    def validate_photo_id(self, value):
        if value is not None and value.organization_id != self.context["request"].user.organization_id:
            raise serializers.ValidationError("That file doesn't belong to your organization.")
        return value


class FailureListSerializer(serializers.ModelSerializer):
    component = ComponentListSerializer(read_only=True)
    project = ProjectListSerializer(read_only=True)
    created_by = AuthorSerializer(read_only=True)

    class Meta:
        model = Failure
        fields = [
            "id",
            "title",
            "component",
            "project",
            "aircraft",
            "date",
            "severity",
            "status",
            "visibility",
            "created_by",
            "created_at",
            "updated_at",
        ]


class FailureDetailSerializer(ContributorsMixin, RestrictedAccessMixin, BookmarkMixin, FailureListSerializer):
    contributors = serializers.SerializerMethodField()
    restricted_to = serializers.SerializerMethodField()
    bookmark_id = serializers.SerializerMethodField()

    class Meta(FailureListSerializer.Meta):
        fields = [
            *FailureListSerializer.Meta.fields,
            "summary",
            "root_cause",
            "corrective_action",
            "preventive_action",
            "contributors",
            "restricted_to",
            "bookmark_id",
        ]


class FailureWriteSerializer(CreationExtrasMixin, serializers.ModelSerializer):
    component_id = OrgScopedPrimaryKeyRelatedField(
        source="component",
        queryset=Component.objects.all(),
        visibility_model_name="component",
        allow_null=True,
        required=False,
    )
    project_id = OrgScopedPrimaryKeyRelatedField(
        source="project",
        queryset=Project.objects.all(),
        visibility_model_name="project",
        allow_null=True,
        required=False,
    )

    class Meta:
        model = Failure
        fields = [
            "title",
            "component_id",
            "project_id",
            "aircraft",
            "date",
            "severity",
            "status",
            "summary",
            "root_cause",
            "corrective_action",
            "preventive_action",
            "visibility",
            "relations",
        ]


class SopListSerializer(CollectionMembershipsMixin, serializers.ModelSerializer):
    category = CategoryRefSerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    created_by = AuthorSerializer(read_only=True)
    collection_memberships = serializers.SerializerMethodField()

    class Meta:
        model = Sop
        fields = [
            "id",
            "title",
            "category",
            "mandatory",
            "visibility",
            "tags",
            "created_by",
            "created_at",
            "updated_at",
            "collection_memberships",
        ]
        list_serializer_class = CollectionMembershipsListSerializer


class SopDetailSerializer(
    ContributorsMixin, RestrictedAccessMixin, BookmarkMixin, CollectionsContextMixin, SopListSerializer
):
    co_authors = AuthorSerializer(many=True, read_only=True)
    contributors = serializers.SerializerMethodField()
    restricted_to = serializers.SerializerMethodField()
    bookmark_id = serializers.SerializerMethodField()
    collections = serializers.SerializerMethodField()

    class Meta(SopListSerializer.Meta):
        fields = [
            *SopListSerializer.Meta.fields,
            "co_authors",
            "safety_notes",
            "content",
            "contributors",
            "restricted_to",
            "bookmark_id",
            "collections",
        ]


class SopWriteSerializer(ProjectLinkMixin, serializers.ModelSerializer):
    category_id = OrgScopedPrimaryKeyRelatedField(
        source="category", queryset=Category.objects.all(), allow_null=True, required=False
    )
    tag_names = serializers.ListField(child=serializers.CharField(), required=False)
    co_author_ids = OrgScopedPrimaryKeyRelatedField(
        source="co_authors", queryset=User.objects.all(), many=True, required=False, write_only=True
    )

    class Meta:
        model = Sop
        fields = [
            "title",
            "category_id",
            "mandatory",
            "safety_notes",
            "content",
            "visibility",
            "tag_names",
            "co_author_ids",
            "project_id",
            "relations",
        ]


class TestListSerializer(serializers.ModelSerializer):
    project = ProjectListSerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    created_by = AuthorSerializer(read_only=True)

    class Meta:
        model = Test
        fields = [
            "id",
            "title",
            "test_type",
            "date",
            "location",
            "project",
            "status",
            "pass_fail",
            "visibility",
            "tags",
            "created_by",
            "created_at",
            "updated_at",
        ]


class TestDetailSerializer(ContributorsMixin, RestrictedAccessMixin, BookmarkMixin, TestListSerializer):
    contributors = serializers.SerializerMethodField()
    restricted_to = serializers.SerializerMethodField()
    bookmark_id = serializers.SerializerMethodField()

    class Meta(TestListSerializer.Meta):
        fields = [
            *TestListSerializer.Meta.fields,
            "objective",
            "configuration",
            "procedure",
            "results",
            "conclusion",
            "contributors",
            "restricted_to",
            "bookmark_id",
        ]


class TestWriteSerializer(CreationExtrasMixin, serializers.ModelSerializer):
    project_id = OrgScopedPrimaryKeyRelatedField(
        source="project",
        queryset=Project.objects.all(),
        visibility_model_name="project",
        allow_null=True,
        required=False,
    )
    tag_names = serializers.ListField(child=serializers.CharField(), required=False)

    class Meta:
        model = Test
        fields = [
            "title",
            "test_type",
            "date",
            "location",
            "project_id",
            "objective",
            "status",
            "configuration",
            "procedure",
            "results",
            "pass_fail",
            "conclusion",
            "visibility",
            "tag_names",
            "relations",
        ]


class ProjectAttachmentSerializer(serializers.ModelSerializer):
    file = StoredFileSerializer(read_only=True)
    uploaded_by = AuthorSerializer(read_only=True)

    class Meta:
        model = ProjectAttachment
        fields = ["id", "file", "uploaded_by", "created_at"]


class ComponentAttachmentSerializer(serializers.ModelSerializer):
    file = StoredFileSerializer(read_only=True)
    uploaded_by = AuthorSerializer(read_only=True)

    class Meta:
        model = ComponentAttachment
        fields = ["id", "file", "uploaded_by", "created_at"]


class FailureAttachmentSerializer(serializers.ModelSerializer):
    file = StoredFileSerializer(read_only=True)
    uploaded_by = AuthorSerializer(read_only=True)

    class Meta:
        model = FailureAttachment
        fields = ["id", "file", "uploaded_by", "created_at"]


class SopAttachmentSerializer(serializers.ModelSerializer):
    file = StoredFileSerializer(read_only=True)
    uploaded_by = AuthorSerializer(read_only=True)

    class Meta:
        model = SopAttachment
        fields = ["id", "file", "uploaded_by", "created_at"]


class TestAttachmentSerializer(serializers.ModelSerializer):
    file = StoredFileSerializer(read_only=True)
    uploaded_by = AuthorSerializer(read_only=True)

    class Meta:
        model = TestAttachment
        fields = ["id", "file", "uploaded_by", "created_at"]


class DocumentListSerializer(serializers.ModelSerializer):
    category = CategoryRefSerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    created_by = AuthorSerializer(read_only=True)
    file = StoredFileSerializer(read_only=True)
    # API field name stays "organization" (the external author/org, e.g. "SAE International")
    # though the model field is `external_organization`; see Document's docstring.
    organization = serializers.CharField(source="external_organization", required=False, allow_blank=True)

    class Meta:
        model = Document
        fields = [
            "id",
            "title",
            "doc_type",
            "source",
            "author",
            "organization",
            "publication_date",
            "url",
            "file",
            "category",
            "tags",
            "visibility",
            "created_by",
            "created_at",
            "updated_at",
        ]


class DocumentDetailSerializer(ContributorsMixin, RestrictedAccessMixin, BookmarkMixin, DocumentListSerializer):
    contributors = serializers.SerializerMethodField()
    restricted_to = serializers.SerializerMethodField()
    bookmark_id = serializers.SerializerMethodField()

    class Meta(DocumentListSerializer.Meta):
        fields = [
            *DocumentListSerializer.Meta.fields,
            "description",
            "contributors",
            "restricted_to",
            "bookmark_id",
        ]


class DocumentWriteSerializer(ProjectLinkMixin, serializers.ModelSerializer):
    # Two-phase upload like every other file relationship in this app -
    # upload via files.upload first, then reference the returned id here
    # (see DocumentEditor.tsx), same pattern as the *AttachmentListView.post
    # endpoints rather than a raw file field on create.
    file_id = OrgScopedPrimaryKeyRelatedField(
        source="file", queryset=StoredFile.objects.all(), allow_null=True, required=False
    )
    category_id = OrgScopedPrimaryKeyRelatedField(
        source="category", queryset=Category.objects.all(), allow_null=True, required=False
    )
    tag_names = serializers.ListField(child=serializers.CharField(), required=False)
    # See DocumentListSerializer's matching comment - API name unchanged.
    organization = serializers.CharField(source="external_organization", required=False, allow_blank=True)

    class Meta:
        model = Document
        fields = [
            "title",
            "description",
            "doc_type",
            "source",
            "author",
            "organization",
            "publication_date",
            "url",
            "file_id",
            "category_id",
            "tag_names",
            "visibility",
            "project_id",
            "relations",
        ]


class TrashedItemSerializer(serializers.Serializer):
    """One row of the trash page. Built from (model name, instance) pairs
    (see trash.trashed_items_for) - every trashable type in one list."""

    type = serializers.CharField()
    id = serializers.UUIDField()
    title = serializers.CharField()
    deleted_at = serializers.DateTimeField()
    deleted_by = AuthorSerializer(allow_null=True)
    purge_at = serializers.DateTimeField()

    def to_representation(self, item):
        from . import trash

        model_name, instance = item
        return super().to_representation(
            {
                "type": model_name,
                "id": instance.pk,
                "title": trash.title_of(model_name, instance),
                "deleted_at": instance.deleted_at,
                "deleted_by": instance.deleted_by,
                "purge_at": trash.purge_at(instance),
            }
        )


class ShareLinkSerializer(serializers.ModelSerializer):
    """A public link as its managers see it (creator / share_link.manage) -
    including the token, so it can be copied again."""

    type = serializers.CharField(source="content_type.model", read_only=True)
    token = serializers.SerializerMethodField()
    target_title = serializers.SerializerMethodField()
    created_by = AuthorSerializer(read_only=True)
    is_active = serializers.SerializerMethodField()

    class Meta:
        model = ShareLink
        fields = [
            "id",
            "type",
            "object_id",
            "target_title",
            "label",
            "token",
            "created_by",
            "created_at",
            "expires_at",
            "revoked_at",
            "view_count",
            "last_viewed_at",
            "is_active",
        ]

    def get_token(self, obj) -> str:
        from . import sharing

        return sharing.token_for(obj)

    def get_target_title(self, obj) -> str | None:
        target = obj.target
        return getattr(target, "title", None)

    def get_is_active(self, obj) -> bool:
        """Not revoked or expired. Other reasons a link may not open (sharing
        switched off, the item unpublished/trashed) show on the public page."""
        from django.utils import timezone

        return obj.revoked_at is None and (obj.expires_at is None or obj.expires_at > timezone.now())


class CreateShareLinkSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=["article", "sop"])
    object_id = serializers.UUIDField()
    label = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    # null = never expires.
    expires_in_days = serializers.IntegerField(required=False, allow_null=True, default=30)


class PublicShareAttachmentSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    original_filename = serializers.CharField()
    content_type = serializers.CharField()
    size = serializers.IntegerField()


class PublicShareSerializer(serializers.Serializer):
    """What someone opening a share link sees - deliberately minimal: no ids
    of people, no emails, no comments, related items or other content."""

    type = serializers.CharField()
    title = serializers.CharField()
    excerpt = serializers.CharField(allow_blank=True)
    content = serializers.CharField(allow_blank=True)
    safety_notes = serializers.CharField(allow_blank=True)
    author_name = serializers.CharField(allow_null=True)
    updated_at = serializers.DateTimeField()
    organization_name = serializers.CharField()
    expires_at = serializers.DateTimeField(allow_null=True)
    attachments = PublicShareAttachmentSerializer(many=True)
