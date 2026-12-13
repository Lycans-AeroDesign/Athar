"""Builds a per-organization data+files export archive - see
BackupJob/tasks.py. Streams each org-scoped model via .iterator() into a CSV
file inside the archive, and streams each of the org's uploaded files into
the same archive, so memory use stays flat regardless of how much data or
how many files the org has - nothing here ever loads a whole table or a
whole file into memory at once.

The archive is meant to be enough to rebuild the organization from scratch
(see restore.py) - including users' password hashes, so restored members
log in with their existing passwords. That makes every archive as sensitive
as the database itself: treat it like a credentials dump, not just a
content export. Hashes only, never anything reversible - and is_staff/
is_superuser are never exported (those are instance-operator flags, not
org data, and restore must never be able to grant them).

Each model's exported columns are an explicit whitelist (not "every field
the model happens to have") so a new, possibly sensitive field added to a
model later doesn't silently end up in every org's backup without a
deliberate decision to include it - same reasoning AuthorSerializer's own
docstring gives for not just reusing the real User model shape.
"""

import csv
import hashlib
import io
import json
import logging
import secrets
import shutil
import tempfile
import zipfile
from contextlib import contextmanager
from datetime import timedelta
from pathlib import Path

import zstandard
from django.conf import settings
from django.core.files import File
from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from accounts.models import InvitationCode, User
from audit.models import AuditLog
from core import crypto
from core.models import SoftDeleteModel
from files.models import StoredFile
from knowledge.models import (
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
    Sop,
    SopAttachment,
    StorageLocation,
    Tag,
    Test,
    TestAttachment,
)
from organization.models import OrganizationSettings
from policies.models import PolicyAcceptance, PolicyDraft, PolicyVersion
from rbac.models import Role, RolePermission, UserRole
from training.models import (
    Course,
    CourseCategory,
    CourseEnrollment,
    CourseModule,
    CourseResource,
    LearningObjective,
    Lesson,
    LessonKnowledgeReference,
    LessonProgress,
)

from .models import BackupDownloadLink, BackupJob, RestoreJob

logger = logging.getLogger(__name__)


def _s(value) -> str:
    return "" if value is None else str(value)


def _tags(obj) -> str:
    return ";".join(tag.name for tag in obj.tags.all())


def _tag_ids(obj) -> str:
    return ";".join(str(tag.id) for tag in obj.tags.all())


def _co_author_ids(obj) -> str:
    return ";".join(str(user.id) for user in obj.co_authors.all())


def _content_type_name(obj) -> str:
    return obj.content_type.model


def _audit_target_type(obj) -> str:
    content_type = obj.target_content_type
    return f"{content_type.app_label}.{content_type.model}" if content_type else ""


def _json(value) -> str:
    # Real JSON (not Python's str() repr, which uses single-quoted literal
    # syntax) - restore.py needs json.loads() to read this back correctly.
    return json.dumps(value)


def _attachment_spec(model, filename: str, parent_field: str, organization):
    # No own `organization` FK on any attachment model (see core.models.
    # OrganizationScopedModel's docstring - reached only through an
    # already-scoped parent), so scoping goes through that parent instead.
    return (
        model.objects.filter(**{f"{parent_field}__organization": organization}).select_related("uploaded_by"),
        filename,
        [
            ("id", lambda o: _s(o.id)),
            (f"{parent_field}_id", lambda o: _s(getattr(o, f"{parent_field}_id"))),
            ("file_id", lambda o: _s(o.file_id)),
            ("uploaded_by_id", lambda o: _s(o.uploaded_by_id)),
            ("uploaded_by_email", lambda o: _s(o.uploaded_by and o.uploaded_by.email)),
            ("created_at", lambda o: _s(o.created_at)),
        ],
    )


# Each entry: (queryset, csv filename, [(header, extractor(obj) -> str), ...]).
# `queryset` is already org-filtered and (where relevant) prefetches whatever
# the extractors need, so iterating it via .iterator() below never triggers
# per-row queries.
def _export_specs(organization):
    return [
        (
            User.objects.filter(organization=organization).order_by("date_joined"),
            "users.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("email", lambda o: o.email),
                ("username", lambda o: _s(o.username)),
                ("first_name", lambda o: o.first_name),
                ("last_name", lambda o: o.last_name),
                ("title", lambda o: o.title),
                ("profile_picture_id", lambda o: _s(o.profile_picture_id)),
                ("is_active", lambda o: _s(o.is_active)),
                ("password", lambda o: o.password),
                ("last_login", lambda o: _s(o.last_login)),
                ("preferences", lambda o: _json(o.preferences)),
                ("email_visible", lambda o: _s(o.email_visible)),
                ("date_joined", lambda o: _s(o.date_joined)),
            ],
        ),
        (
            Role.objects.filter(organization=organization),
            "roles.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("name", lambda o: o.name),
                ("description", lambda o: o.description),
                ("is_system", lambda o: _s(o.is_system)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            UserRole.objects.filter(role__organization=organization).select_related("user", "role"),
            "user_roles.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("user_id", lambda o: _s(o.user_id)),
                ("user_email", lambda o: o.user.email),
                ("role_id", lambda o: _s(o.role_id)),
                ("role_name", lambda o: o.role.name),
                ("granted_by_id", lambda o: _s(o.granted_by_id)),
                ("granted_at", lambda o: _s(o.granted_at)),
            ],
        ),
        (
            RolePermission.objects.filter(role__organization=organization).select_related("role", "permission"),
            "role_permissions.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("role_id", lambda o: _s(o.role_id)),
                ("role_name", lambda o: o.role.name),
                ("permission_codename", lambda o: o.permission.codename),
                ("granted_by_id", lambda o: _s(o.granted_by_id)),
                ("granted_at", lambda o: _s(o.granted_at)),
            ],
        ),
        (
            InvitationCode.objects.filter(organization=organization),
            "invitation_codes.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("code", lambda o: o.code),
                ("max_uses", lambda o: _s(o.max_uses)),
                ("uses_count", lambda o: _s(o.uses_count)),
                ("expires_at", lambda o: _s(o.expires_at)),
                ("revoked_at", lambda o: _s(o.revoked_at)),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_at", lambda o: _s(o.created_at)),
            ],
        ),
        (
            Category.objects.filter(organization=organization),
            "categories.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("name", lambda o: o.name),
                ("slug", lambda o: o.slug),
                ("description", lambda o: o.description),
                ("created_at", lambda o: _s(o.created_at)),
            ],
        ),
        (
            Tag.objects.filter(organization=organization),
            "tags.csv",
            [("id", lambda o: _s(o.id)), ("name", lambda o: o.name), ("created_at", lambda o: _s(o.created_at))],
        ),
        (
            Article.all_objects.filter(organization=organization)
            .select_related("category", "author")
            .prefetch_related("tags", "co_authors"),
            "articles.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("title", lambda o: o.title),
                ("slug", lambda o: o.slug),
                ("excerpt", lambda o: o.excerpt),
                ("content", lambda o: o.content),
                ("status", lambda o: o.status),
                ("visibility", lambda o: o.visibility),
                ("category_id", lambda o: _s(o.category_id)),
                ("category", lambda o: _s(o.category and o.category.name)),
                ("tag_ids", _tag_ids),
                ("tags", _tags),
                ("author_id", lambda o: _s(o.author_id)),
                ("author_email", lambda o: _s(o.author and o.author.email)),
                ("co_author_ids", _co_author_ids),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
                ("published_at", lambda o: _s(o.published_at)),
            ],
        ),
        (
            ArticleRevision.objects.filter(article__organization=organization).select_related("article", "edited_by"),
            "article_revisions.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("article_id", lambda o: _s(o.article_id)),
                ("title", lambda o: o.title),
                ("content", lambda o: o.content),
                ("edited_by_id", lambda o: _s(o.edited_by_id)),
                ("edited_by_email", lambda o: _s(o.edited_by and o.edited_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
            ],
        ),
        (
            Question.all_objects.filter(organization=organization)
            .select_related("author")
            .prefetch_related("tags", "co_authors"),
            "questions.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("title", lambda o: o.title),
                ("body", lambda o: o.body),
                ("status", lambda o: o.status),
                ("visibility", lambda o: o.visibility),
                ("tag_ids", _tag_ids),
                ("tags", _tags),
                ("author_id", lambda o: _s(o.author_id)),
                ("author_email", lambda o: _s(o.author and o.author.email)),
                ("co_author_ids", _co_author_ids),
                ("accepted_answer_id", lambda o: _s(o.accepted_answer_id)),
                ("promoted_to_article_id", lambda o: _s(o.promoted_to_article_id)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            Answer.objects.filter(question__organization=organization).select_related("question", "author"),
            "answers.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("question_id", lambda o: _s(o.question_id)),
                ("body", lambda o: o.body),
                ("author_id", lambda o: _s(o.author_id)),
                ("author_email", lambda o: _s(o.author and o.author.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            Project.all_objects.filter(organization=organization).select_related("created_by").prefetch_related("tags"),
            "projects.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("name", lambda o: o.name),
                ("description", lambda o: o.description),
                ("status", lambda o: o.status),
                ("visibility", lambda o: o.visibility),
                ("tag_ids", _tag_ids),
                ("tags", _tags),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            ComponentCategory.objects.filter(organization=organization),
            "component_categories.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("name", lambda o: o.name),
                ("slug", lambda o: o.slug),
                ("description", lambda o: o.description),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            StorageLocation.objects.filter(organization=organization),
            "storage_locations.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("name", lambda o: o.name),
                ("description", lambda o: o.description),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            Component.all_objects.filter(organization=organization)
            .select_related("category", "location", "created_by", "updated_by")
            .prefetch_related("tags"),
            "components.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("name", lambda o: o.name),
                ("category_id", lambda o: _s(o.category_id)),
                ("category", lambda o: _s(o.category and o.category.name)),
                ("photo_id", lambda o: _s(o.photo_id)),
                ("manufacturer", lambda o: o.manufacturer),
                ("part_number", lambda o: o.part_number),
                ("link", lambda o: o.link),
                ("quantity_available", lambda o: _s(o.quantity_available)),
                ("status", lambda o: o.status),
                ("inventory_type", lambda o: o.inventory_type),
                ("location_id", lambda o: _s(o.location_id)),
                ("location", lambda o: _s(o.location and o.location.name)),
                ("unit", lambda o: o.unit),
                ("condition", lambda o: o.condition),
                ("stock_status", lambda o: o.stock_status),
                ("min_quantity", lambda o: _s(o.min_quantity)),
                ("inventory_notes", lambda o: o.inventory_notes),
                ("updated_by_id", lambda o: _s(o.updated_by_id)),
                ("summary", lambda o: o.summary),
                ("specifications", lambda o: _json(o.specifications)),
                ("visibility", lambda o: o.visibility),
                ("tag_ids", _tag_ids),
                ("tags", _tags),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            Failure.all_objects.filter(organization=organization).select_related("component", "project", "created_by"),
            "failures.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("title", lambda o: o.title),
                ("component_id", lambda o: _s(o.component_id)),
                ("component", lambda o: _s(o.component and o.component.name)),
                ("project_id", lambda o: _s(o.project_id)),
                ("project", lambda o: _s(o.project and o.project.name)),
                ("aircraft", lambda o: o.aircraft),
                ("date", lambda o: _s(o.date)),
                ("severity", lambda o: o.severity),
                ("status", lambda o: o.status),
                ("summary", lambda o: o.summary),
                ("root_cause", lambda o: o.root_cause),
                ("corrective_action", lambda o: o.corrective_action),
                ("preventive_action", lambda o: o.preventive_action),
                ("visibility", lambda o: o.visibility),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            Sop.all_objects.filter(organization=organization)
            .select_related("category", "created_by")
            .prefetch_related("tags", "co_authors"),
            "sops.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("title", lambda o: o.title),
                ("category_id", lambda o: _s(o.category_id)),
                ("category", lambda o: _s(o.category and o.category.name)),
                ("mandatory", lambda o: _s(o.mandatory)),
                ("safety_notes", lambda o: o.safety_notes),
                ("content", lambda o: o.content),
                ("visibility", lambda o: o.visibility),
                ("tag_ids", _tag_ids),
                ("tags", _tags),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("co_author_ids", _co_author_ids),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            Test.all_objects.filter(organization=organization)
            .select_related("project", "created_by")
            .prefetch_related("tags"),
            "tests.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("title", lambda o: o.title),
                ("test_type", lambda o: o.test_type),
                ("date", lambda o: _s(o.date)),
                ("location", lambda o: o.location),
                ("project_id", lambda o: _s(o.project_id)),
                ("project", lambda o: _s(o.project and o.project.name)),
                ("objective", lambda o: o.objective),
                ("status", lambda o: o.status),
                ("configuration", lambda o: o.configuration),
                ("procedure", lambda o: o.procedure),
                ("results", lambda o: o.results),
                ("pass_fail", lambda o: o.pass_fail),
                ("conclusion", lambda o: o.conclusion),
                ("visibility", lambda o: o.visibility),
                ("tag_ids", _tag_ids),
                ("tags", _tags),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            # Ordered after every model a collection can reference so restore's
            # insert order keeps content first - mirror of restore.py, which
            # creates collections before the generic-FK items pass.
            Collection.objects.filter(organization=organization)
            .select_related("category", "created_by")
            .prefetch_related("tags"),
            "collections.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("title", lambda o: o.title),
                ("slug", lambda o: o.slug),
                ("description", lambda o: o.description),
                ("mode", lambda o: o.mode),
                ("content_scope", lambda o: o.content_scope),
                ("visibility", lambda o: o.visibility),
                ("category_id", lambda o: _s(o.category_id)),
                ("category", lambda o: _s(o.category and o.category.name)),
                ("tag_ids", _tag_ids),
                ("tags", _tags),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            # Items point at content via a generic FK; the CSV stores the raw
            # model name plus id pair (same shape as knowledge_relations.csv)
            # so restore can map them through ctx.generic_target.
            CollectionItem.objects.filter(collection__organization=organization)
            .select_related("content_type")
            .order_by("collection_id", "order", "id"),
            "collection_items.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("collection_id", lambda o: _s(o.collection_id)),
                ("content_type", lambda o: o.content_type.model),
                ("object_id", lambda o: _s(o.object_id)),
                ("order", lambda o: _s(o.order)),
                ("phase_title", lambda o: o.phase_title),
                ("note", lambda o: o.note),
                ("created_at", lambda o: _s(o.created_at)),
            ],
        ),
        (
            Document.all_objects.filter(organization=organization)
            .select_related("category", "created_by", "file")
            .prefetch_related("tags"),
            "documents.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("title", lambda o: o.title),
                ("description", lambda o: o.description),
                ("doc_type", lambda o: o.doc_type),
                ("source", lambda o: o.source),
                ("author", lambda o: o.author),
                ("external_organization", lambda o: o.external_organization),
                ("publication_date", lambda o: _s(o.publication_date)),
                ("url", lambda o: o.url),
                ("file_id", lambda o: _s(o.file_id)),
                ("category_id", lambda o: _s(o.category_id)),
                ("category", lambda o: _s(o.category and o.category.name)),
                ("tag_ids", _tag_ids),
                ("tags", _tags),
                ("visibility", lambda o: o.visibility),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            KnowledgeRelation.objects.filter(organization=organization).select_related(
                "source_content_type", "target_content_type", "created_by"
            ),
            "knowledge_relations.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("source_type", lambda o: o.source_content_type.model),
                ("source_object_id", lambda o: _s(o.source_object_id)),
                ("target_type", lambda o: o.target_content_type.model),
                ("target_object_id", lambda o: _s(o.target_object_id)),
                ("relation_type", lambda o: o.relation_type),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
            ],
        ),
        (
            RestrictedAccessGrant.objects.filter(organization=organization).select_related(
                "content_type", "granted_user", "granted_by"
            ),
            "restricted_access_grants.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("content_type", _content_type_name),
                ("object_id", lambda o: _s(o.object_id)),
                ("granted_user_id", lambda o: _s(o.granted_user_id)),
                ("granted_user_email", lambda o: o.granted_user.email),
                ("granted_by_id", lambda o: _s(o.granted_by_id)),
                ("granted_by_email", lambda o: _s(o.granted_by and o.granted_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            Bookmark.objects.filter(organization=organization).select_related("content_type", "user"),
            "bookmarks.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("content_type", _content_type_name),
                ("object_id", lambda o: _s(o.object_id)),
                ("user_id", lambda o: _s(o.user_id)),
                ("user_email", lambda o: o.user.email),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            StoredFile.objects.filter(organization=organization).select_related("uploaded_by"),
            "files_metadata.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("original_filename", lambda o: o.original_filename),
                ("content_type", lambda o: o.content_type),
                ("size", lambda o: _s(o.size)),
                ("uploaded_by_id", lambda o: _s(o.uploaded_by_id)),
                ("uploaded_by_email", lambda o: _s(o.uploaded_by and o.uploaded_by.email)),
                ("required_permission", lambda o: o.required_permission),
                ("confirmed_at", lambda o: _s(o.confirmed_at)),
                ("created_at", lambda o: _s(o.created_at)),
            ],
        ),
        _attachment_spec(ArticleAttachment, "article_attachments.csv", "article", organization),
        _attachment_spec(QuestionAttachment, "question_attachments.csv", "question", organization),
        _attachment_spec(ProjectAttachment, "project_attachments.csv", "project", organization),
        _attachment_spec(ComponentAttachment, "component_attachments.csv", "component", organization),
        _attachment_spec(FailureAttachment, "failure_attachments.csv", "failure", organization),
        _attachment_spec(SopAttachment, "sop_attachments.csv", "sop", organization),
        _attachment_spec(TestAttachment, "test_attachments.csv", "test", organization),
        (
            AuditLog.objects.filter(organization=organization).select_related("actor", "target_content_type"),
            "audit_log.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("actor_id", lambda o: _s(o.actor_id)),
                ("actor_email", lambda o: _s(o.actor and o.actor.email)),
                ("action", lambda o: o.action),
                ("target_type", _audit_target_type),
                ("target_object_id", lambda o: _s(o.target_object_id)),
                ("target_repr", lambda o: o.target_repr),
                ("metadata", lambda o: _json(o.metadata)),
                ("ip_address", lambda o: _s(o.ip_address)),
                ("user_agent", lambda o: o.user_agent),
                ("created_at", lambda o: _s(o.created_at)),
            ],
        ),
        (
            CourseCategory.objects.filter(organization=organization),
            "course_categories.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("name", lambda o: o.name),
                ("slug", lambda o: o.slug),
                ("description", lambda o: o.description),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            Course.all_objects.filter(organization=organization)
            .select_related("category", "author", "cover_image")
            .prefetch_related("co_authors"),
            "courses.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("title", lambda o: o.title),
                ("slug", lambda o: o.slug),
                ("short_description", lambda o: o.short_description),
                ("description", lambda o: o.description),
                ("cover_image_id", lambda o: _s(o.cover_image_id)),
                ("category_id", lambda o: _s(o.category_id)),
                ("category", lambda o: _s(o.category and o.category.name)),
                ("difficulty", lambda o: o.difficulty),
                ("estimated_minutes", lambda o: _s(o.estimated_minutes)),
                ("status", lambda o: o.status),
                ("visibility", lambda o: o.visibility),
                ("author_id", lambda o: _s(o.author_id)),
                ("author_email", lambda o: _s(o.author and o.author.email)),
                ("co_author_ids", _co_author_ids),
                ("published_at", lambda o: _s(o.published_at)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            CourseModule.objects.filter(course__organization=organization).select_related("course"),
            "course_modules.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("course_id", lambda o: _s(o.course_id)),
                ("title", lambda o: o.title),
                ("description", lambda o: o.description),
                ("order", lambda o: _s(o.order)),
                ("estimated_minutes", lambda o: _s(o.estimated_minutes)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            Lesson.objects.filter(module__course__organization=organization).select_related("module"),
            "lessons.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("module_id", lambda o: _s(o.module_id)),
                ("title", lambda o: o.title),
                ("short_description", lambda o: o.short_description),
                ("lesson_type", lambda o: o.lesson_type),
                ("content", lambda o: o.content),
                ("order", lambda o: _s(o.order)),
                ("estimated_minutes", lambda o: _s(o.estimated_minutes)),
                ("is_required", lambda o: _s(o.is_required)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            LearningObjective.objects.filter(lesson__module__course__organization=organization).select_related(
                "lesson"
            ),
            "learning_objectives.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("lesson_id", lambda o: _s(o.lesson_id)),
                ("text", lambda o: o.text),
                ("order", lambda o: _s(o.order)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            CourseResource.objects.filter(lesson__module__course__organization=organization).select_related(
                "lesson", "stored_file", "created_by"
            ),
            "course_resources.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("lesson_id", lambda o: _s(o.lesson_id)),
                ("title", lambda o: o.title),
                ("description", lambda o: o.description),
                ("resource_type", lambda o: o.resource_type),
                ("provider", lambda o: o.provider),
                ("url", lambda o: o.url),
                ("stored_file_id", lambda o: _s(o.stored_file_id)),
                ("is_primary", lambda o: _s(o.is_primary)),
                ("order", lambda o: _s(o.order)),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            LessonKnowledgeReference.objects.filter(lesson__module__course__organization=organization).select_related(
                "lesson", "content_type", "created_by"
            ),
            "lesson_knowledge_references.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("lesson_id", lambda o: _s(o.lesson_id)),
                ("content_type", _content_type_name),
                ("object_id", lambda o: _s(o.object_id)),
                ("note", lambda o: o.note),
                ("order", lambda o: _s(o.order)),
                ("created_by_id", lambda o: _s(o.created_by_id)),
                ("created_by_email", lambda o: _s(o.created_by and o.created_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            CourseEnrollment.objects.filter(organization=organization).select_related("course", "user"),
            "course_enrollments.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("course_id", lambda o: _s(o.course_id)),
                ("user_id", lambda o: _s(o.user_id)),
                ("user_email", lambda o: o.user.email),
                ("status", lambda o: o.status),
                ("enrolled_at", lambda o: _s(o.enrolled_at)),
                ("completed_at", lambda o: _s(o.completed_at)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            LessonProgress.objects.filter(enrollment__organization=organization).select_related("enrollment", "lesson"),
            "lesson_progress.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("enrollment_id", lambda o: _s(o.enrollment_id)),
                ("lesson_id", lambda o: _s(o.lesson_id)),
                ("completed_at", lambda o: _s(o.completed_at)),
            ],
        ),
        (
            PolicyDraft.objects.filter(organization=organization),
            "policy_drafts.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("kind", lambda o: o.kind),
                ("title", lambda o: o.title),
                ("content", lambda o: o.content),
                ("updated_by_id", lambda o: _s(o.updated_by_id)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            PolicyVersion.objects.filter(organization=organization).select_related("published_by"),
            "policy_versions.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("kind", lambda o: o.kind),
                ("version", lambda o: _s(o.version)),
                ("title", lambda o: o.title),
                ("content", lambda o: o.content),
                ("is_current", lambda o: _s(o.is_current)),
                ("published_at", lambda o: _s(o.published_at)),
                ("published_by_id", lambda o: _s(o.published_by_id)),
                ("published_by_email", lambda o: _s(o.published_by and o.published_by.email)),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
        (
            PolicyAcceptance.objects.filter(version__organization=organization).select_related("user"),
            "policy_acceptances.csv",
            [
                ("id", lambda o: _s(o.id)),
                ("version_id", lambda o: _s(o.version_id)),
                ("user_id", lambda o: _s(o.user_id)),
                ("user_email", lambda o: o.user.email),
                ("created_at", lambda o: _s(o.created_at)),
                ("updated_at", lambda o: _s(o.updated_at)),
            ],
        ),
    ]


def _write_csv_entry(zf: zipfile.ZipFile, filename: str, columns, queryset) -> None:
    with zf.open(filename, "w") as raw:
        text_stream = io.TextIOWrapper(raw, encoding="utf-8", newline="")
        writer = csv.writer(text_stream)
        writer.writerow([header for header, _ in columns])
        for obj in queryset.iterator(chunk_size=2000):
            writer.writerow([extractor(obj) for _, extractor in columns])
        text_stream.flush()


def _write_organization_settings(zf: zipfile.ZipFile, organization) -> None:
    settings_row = OrganizationSettings.load(organization)
    with zf.open("organization_settings.csv", "w") as raw:
        text_stream = io.TextIOWrapper(raw, encoding="utf-8", newline="")
        writer = csv.writer(text_stream)
        writer.writerow(
            [
                "name",
                "logo_id",
                "favicon_id",
                "primary_color",
                "secondary_color",
                "primary_color_dark",
                "secondary_color_dark",
                "max_upload_size_mb",
                "product_tour_enabled",
                "share_links_enabled",
                "updated_at",
            ]
        )
        writer.writerow(
            [
                settings_row.name,
                _s(settings_row.logo_id),
                _s(settings_row.favicon_id),
                settings_row.primary_color,
                settings_row.secondary_color,
                settings_row.primary_color_dark,
                settings_row.secondary_color_dark,
                _s(settings_row.max_upload_size_mb),
                _s(settings_row.product_tour_enabled),
                _s(settings_row.share_links_enabled),
                _s(settings_row.updated_at),
            ]
        )
        text_stream.flush()


# Bumped whenever restore.py needs to tell archive generations apart. 1 is
# every archive made before the manifest existed (content-only restore).
ARCHIVE_FORMAT_VERSION = 2


def _write_manifest(zf: zipfile.ZipFile, organization) -> None:
    # organization_id lets an uploaded archive be matched back to its source
    # organization - see views.RestoreJobUploadView.
    manifest = {
        "format_version": ARCHIVE_FORMAT_VERSION,
        "organization_id": str(organization.id),
        "organization_name": organization.name,
        "created_at": timezone.now().isoformat(),
    }
    zf.writestr("manifest.json", json.dumps(manifest, indent=2))


def _write_files(zf: zipfile.ZipFile, organization) -> None:
    for stored_file in StoredFile.objects.filter(organization=organization).iterator(chunk_size=500):
        if not stored_file.file:
            continue
        entry_name = f"files/{stored_file.id}/{stored_file.original_filename}"
        try:
            source = stored_file.file.open("rb")
        except FileNotFoundError:
            # Bytes gone from storage - skip the one file rather than fail the
            # whole backup. Restore already treats a file row without bytes as
            # missing (summary.missing_files).
            logger.warning("Backup skipped stored file %s: bytes missing from storage", stored_file.id)
            continue
        with source, zf.open(entry_name, "w") as destination:
            shutil.copyfileobj(source, destination, length=1024 * 1024)


# Zstandard frame header magic number (RFC 8878: 0xFD2FB528 in little-endian).
ZSTD_MAGIC = b"\x28\xb5\x2f\xfd"

_DECOMPRESS_CHUNK = 1024 * 1024


class ArchiveTooLarge(Exception):
    """A compressed archive that expands past max_expanded_archive_bytes() -
    worded for the admin, since it ends up as RestoreJob.error / a 400."""

    def __init__(self):
        super().__init__("This archive expands to an unreasonable size.")


def max_expanded_archive_bytes() -> int:
    """Ceiling for a decompressed archive - 10x the upload cap, the same
    allowance views._validate_zip_archive's zip-bomb guard gives entry sizes
    (a real backup is mostly already-compressed uploads, so it barely grows)."""
    return settings.BACKUP_UPLOAD_MAX_SIZE_MB * 1024 * 1024 * 10


def decompress_zstd_bounded(source, destination, *, max_bytes: int | None = None) -> None:
    """Streams a Zstandard archive into `destination`, raising ArchiveTooLarge
    as soon as the output passes `max_bytes` - not after. Uploaded archives are
    untrusted and zstd can expand repetitive input by several thousand times,
    so an unbounded copy_stream lets a small upload fill the server's disk
    before any later size check gets to run."""
    limit = max_expanded_archive_bytes() if max_bytes is None else max_bytes
    written = 0
    reader = zstandard.ZstdDecompressor().stream_reader(source, read_across_frames=True)
    while chunk := reader.read(_DECOMPRESS_CHUNK):
        written += len(chunk)
        if written > limit:
            raise ArchiveTooLarge()
        destination.write(chunk)


# Every soft-deletable type's export (queried through all_objects) also
# records whether the row is in the trash, so a restore puts it back there.
_TRASH_COLUMNS = [
    ("deleted_at", lambda o: _s(o.deleted_at)),
    ("deleted_by_id", lambda o: _s(o.deleted_by_id)),
]


def build_org_backup_archive(job: BackupJob) -> None:
    """Writes the full export to a temp file on disk (never in memory, so
    this scales to a large org's data/files) then assigns it to
    `job.archive` - the caller (tasks.generate_org_backup) is responsible
    for job.save() afterward.

    CSV data and uploaded files are assembled into an uncompressed ZIP container,
    then compressed with Zstandard (level 3 for ultra-fast, high-ratio compression),
    and finally encrypted at rest with the server key."""
    organization = job.organization
    with tempfile.TemporaryDirectory() as tmp_dir:
        archive_path = Path(tmp_dir) / f"{job.id}.zip"
        with zipfile.ZipFile(archive_path, "w", compression=zipfile.ZIP_STORED) as zf:
            _write_manifest(zf, organization)
            _write_organization_settings(zf, organization)
            for queryset, filename, columns in _export_specs(organization):
                if issubclass(queryset.model, SoftDeleteModel):
                    columns = [*columns, *_TRASH_COLUMNS]
                _write_csv_entry(zf, filename, columns, queryset)
            _write_files(zf, organization)

        archive_size = archive_path.stat().st_size
        compressed_path = Path(tmp_dir) / f"{job.id}.zip.zst"
        cctx = zstandard.ZstdCompressor(level=3)
        with open(archive_path, "rb") as source, open(compressed_path, "wb") as destination:
            cctx.copy_stream(source, destination, size=archive_size)

        # Encrypted at rest with the server key - the archive is as
        # sensitive as the database (see module docstring). Downloads
        # re-encrypt it with the admin's passphrase (services.create_download_link).
        encrypted_path = Path(tmp_dir) / f"{job.id}.zip.enc"
        with open(compressed_path, "rb") as source, open(encrypted_path, "wb") as destination:
            crypto.encrypt_file(source, destination)
        with open(encrypted_path, "rb") as archive_file:
            job.archive.save(f"{job.id}.zip.enc", File(archive_file), save=False)


@contextmanager
def open_decrypted_archive(archive_field):
    """Yields a seekable plaintext zip file for a stored archive (BackupJob.archive
    or RestoreJob.uploaded_archive) - decrypted, and decompressed when it's
    Zstandard, into a temp file. zipfile needs to seek, so this yields a seekable
    file positioned at 0. Stored archives are always encrypted; anything else
    raises crypto.DecryptionError."""
    with archive_field.open("rb") as stored:
        with tempfile.TemporaryFile() as decrypted:
            crypto.decrypt_file(stored, decrypted)
            decrypted.seek(0)
            magic = decrypted.read(4)
            decrypted.seek(0)
            if magic == ZSTD_MAGIC:
                with tempfile.TemporaryFile() as decompressed:
                    decompress_zstd_bounded(decrypted, decompressed)
                    decompressed.seek(0)
                    yield decompressed
            else:
                yield decrypted


# --- Download links -----------------------------------------------------------
#
# A backup is downloaded through a short-lived link rather than one POST that
# streams the file back: the browser can then fetch it with a plain GET, which
# browser download managers (and the browser's own download bar) handle, and the
# file never has to sit in the page's memory. See BackupDownloadLink.


def _hash_download_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_download_link(job: BackupJob, passphrase: str, *, user, client_ip: str | None) -> str:
    """Creates a link to download `job` encrypted with `passphrase`; returns the
    raw token (shown once - only its hash is stored). The passphrase itself is
    never stored: its derived key is, sealed with the server key."""
    header, key = crypto.new_stream(passphrase)
    token = secrets.token_urlsafe(32)
    BackupDownloadLink.objects.create(
        backup=job,
        created_by=user,
        token_hash=_hash_download_token(token),
        client_ip=client_ip,
        stream_header=header,
        sealed_key=crypto.seal_key(key),
        expires_at=timezone.now() + timedelta(seconds=settings.BACKUP_DOWNLOAD_LINK_TTL_SECONDS),
    )
    return token


def consume_download_link(token: str, *, client_ip: str | None) -> BackupDownloadLink | None:
    """Counts one use of the link and returns it, or None when it doesn't exist,
    has expired, has been used up, is fetched from another address, or its
    backup or creator can no longer download. The use is counted in a single
    UPDATE, so parallel fetches can't use it more than BACKUP_DOWNLOAD_LINK_MAX_USES
    times. Every failure looks the same to the caller (a 404)."""
    links = BackupDownloadLink.objects.filter(
        token_hash=_hash_download_token(token),
        expires_at__gt=timezone.now(),
        uses__lt=settings.BACKUP_DOWNLOAD_LINK_MAX_USES,
        client_ip=client_ip,
    )
    if not links.update(uses=F("uses") + 1):
        return None
    link = BackupDownloadLink.objects.select_related("backup__organization", "created_by").get(
        token_hash=_hash_download_token(token)
    )
    job, creator = link.backup, link.created_by
    if job.status != BackupJob.Status.DONE or not job.archive or not job.organization.is_active:
        return None
    # Someone demoted or deactivated after creating the link loses it too.
    if (
        creator is None
        or not creator.is_active
        or creator.organization_id != job.organization.pk
        or not creator.has_permission("organization.manage")
    ):
        return None
    return link


def delete_expired_download_links() -> int:
    deleted, _ = BackupDownloadLink.objects.filter(expires_at__lte=timezone.now()).delete()
    return deleted


# --- Job lifecycle guards --------------------------------------------------------
#
# A worker killed mid-task (OOM on a big org, a deploy) never reaches the
# task's except/finally, so its job stayed RUNNING forever - and the delete
# endpoint refuses RUNNING jobs, so nothing could clear it. A job PENDING or
# RUNNING for longer than BACKUP_JOB_STALE_AFTER_HOURS counts as interrupted:
# it no longer blocks new jobs, can be deleted, and the hourly
# backups.tasks.fail_stale_jobs marks it FAILED.

STALE_JOB_ERROR = "Interrupted - the background worker stopped before this finished. Start it again."


def _stale_cutoff():
    return timezone.now() - timedelta(hours=settings.BACKUP_JOB_STALE_AFTER_HOURS)


def is_stale(job) -> bool:
    return job.status in (job.Status.PENDING, job.Status.RUNNING) and job.updated_at < _stale_cutoff()


def _in_progress(model, organization):
    return model.objects.filter(
        organization=organization,
        status__in=[model.Status.PENDING, model.Status.RUNNING],
        updated_at__gte=_stale_cutoff(),
    )


def lock_and_ensure_idle(organization, *, starting: str) -> None:
    """Call inside transaction.atomic() right before creating a job. Locks the
    organization row so two simultaneous requests can't both pass the check,
    then refuses to start while a restore is in progress (a backup taken
    mid-restore is inconsistent, and two restores would interleave) - or, when
    starting a restore, while a backup is still being built."""
    from organization.models import Organization

    Organization.objects.select_for_update().filter(pk=organization.pk).first()
    if _in_progress(RestoreJob, organization).exists():
        raise ValidationError("A restore is already in progress. Wait for it to finish first.")
    if starting == "restore" and _in_progress(BackupJob, organization).exists():
        raise ValidationError("A backup is being created right now. Wait for it to finish before restoring.")


def fail_stale_jobs() -> int:
    """Marks interrupted jobs FAILED (see above). Returns how many it changed."""
    cutoff = _stale_cutoff()
    changed = 0
    for model in (BackupJob, RestoreJob):
        changed += model.objects.filter(
            status__in=[model.Status.PENDING, model.Status.RUNNING], updated_at__lt=cutoff
        ).update(status=model.Status.FAILED, error=STALE_JOB_ERROR, updated_at=timezone.now())
    return changed
