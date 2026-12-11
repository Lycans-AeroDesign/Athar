/** Standard DRF pagination envelope (backend/config/pagination.py) returned by every list endpoint. */
export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** Personal UI settings, self-service via PATCH /auth/me/ (see backend/accounts/models.py's User.preferences) - add keys as features need them. */
export interface UserPreferences {
  /** Show the per-page search filter on the Projects/Components/Failures/SOPs lists. Defaults to on. */
  engineering_list_filters?: boolean;
  /** Whether this user finished or skipped the first-run product tour (lib/onboarding/tour.ts). */
  has_completed_tour?: boolean;
  /** Whether this user has seen the MarkdownEditor's "Formatting tips" popover (auto-opens once). */
  has_seen_markdown_help?: boolean;
  /** Newest "What's new" entry id this user has been shown (lib/whatsNew.ts). */
  whats_new_seen?: string;
}

export interface User {
  id: string;
  email: string;
  /** Optional, unique when set - not required for login (still email-based). null until a user opts in via /account. */
  username: string | null;
  first_name: string;
  last_name: string;
  /** Free-text role in the team (e.g. "Lead Systems Integration") - distinct from `roles`, which drives permissions. */
  title: string;
  profile_picture: StoredFileRef | null;
  roles: string[];
  permissions: string[];
  preferences: UserPreferences;
  /** Whether other members see this user's email (author cards, profile, member pickers) - see backend knowledge.serializers.visible_email. */
  email_visible: boolean;
  date_joined: string;
  /** Read-only here - toggled only via rbac.setUserActive (requires user.manage), never self-service. */
  is_active: boolean;
  /** Instance operator - unlocks the /platform dashboard. Read-only; set server-side via bootstrap_admin. */
  is_superuser: boolean;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  is_system: boolean;
  permissions: Permission[];
  created_at: string;
  updated_at: string;
}

export interface Permission {
  id: string;
  codename: string;
  description: string;
  created_at: string;
}

export interface InvitationCode {
  id: string;
  code: string;
  created_by: string | null;
  max_uses: number;
  uses_count: number;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  is_valid: boolean;
}

export type BackupJobStatus = "PENDING" | "RUNNING" | "DONE" | "FAILED";

export interface BackupJob {
  id: string;
  status: BackupJobStatus;
  requested_by: string | null;
  error: string;
  created_at: string;
  completed_at: string | null;
  can_download: boolean;
}

export type RestoreJobStatus = "PENDING" | "RUNNING" | "DONE" | "FAILED";

export interface RestoreSummary {
  created: Record<string, number>;
  orphaned_user_refs: number;
  missing_files: number;
  // Absent on restores that ran before members were restored too.
  deactivated_users?: number;
  users_without_password?: number;
}

export interface RestoreJob {
  id: string;
  source_backup_id: string | null;
  uploaded_filename: string;
  status: RestoreJobStatus;
  requested_by: string | null;
  summary: RestoreSummary | Record<string, never>;
  error: string;
  created_at: string;
  completed_at: string | null;
}

export interface AuditLogEntry {
  id: string;
  actor: string | null;
  actor_email: string | null;
  action: string;
  target_repr: string;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

/** One entry of the org-visible activity feeds (backend audit.serializers.
 * ActivityEntrySerializer) - a display-ready actor and a live, linkable target
 * (an answer resolves to its question), unlike the admin-only AuditLogEntry. */
export interface ActivityEntry {
  id: string;
  actor: KnowledgeAuthor | null;
  action: string;
  target: { type: "article" | "question"; id: string; title: string } | null;
  created_at: string;
}

export interface StoredFile {
  id: string;
  original_filename: string;
  content_type: string;
  size: number;
  uploaded_by: string | null;
  required_permission: string;
  download_url: string;
  created_at: string;
}

export interface LoginResponse {
  access: string;
  user: User;
}

export interface StoredFileRef {
  id: string;
  original_filename: string;
  download_url: string;
}

export interface OrganizationSettings {
  id: string;
  name: string;
  logo: StoredFileRef | null;
  favicon: StoredFileRef | null;
  /** Always-public URL (no auth needed) - use this to actually render the image. */
  logo_url: string | null;
  favicon_url: string | null;
  primary_color: string;
  secondary_color: string;
  primary_color_dark: string;
  secondary_color_dark: string;
  /** Org-wide kill switch for the first-run product tour; UserPreferences.has_completed_tour is the per-user flag. */
  product_tour_enabled: boolean;
  /** Org-wide switch for read-only public links (Settings > Features); off by default. */
  share_links_enabled: boolean;
  /** The org's own generic-upload limit in MB (Settings > Identity); null = the platform default is in force. */
  max_upload_size_mb: number | null;
  /** The limit actually enforced against uploads right now: the override above, or the platform default. */
  effective_max_upload_size_mb: number;
  /** Highest value an org admin may configure; may be raised per deployment via MAX_ORG_UPLOAD_SIZE_CEILING_MB. */
  max_upload_size_ceiling: number;
  /** The platform-wide default (MAX_UPLOAD_SIZE_MB) that max_upload_size_mb overrides when null. */
  max_upload_size_platform_default: number;
  /** Instance-wide: mirrors the backend's ENABLE_ORGANIZATION_REGISTRATION; shows the register page's "create organization" tab. */
  organization_registration_enabled: boolean;
  /** Instance-wide: mirrors the backend's EMAIL_ENABLED (SMTP configured); lets admins email reset links. */
  email_enabled: boolean;
  updated_at: string;
}

export interface KnowledgeAuthor {
  id: string;
  first_name: string;
  last_name: string;
  /** null unless the author opted in (User.email_visible), is the viewer, or the viewer has user.manage. */
  email: string | null;
  title: string;
  username: string | null;
  profile_picture: StoredFileRef | null;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  article_count: number;
}

/** A category nested inside an article/SOP/document/collection - no article_count. */
export type CategoryRef = Omit<Category, "article_count">;

export interface Tag {
  id: string;
  name: string;
}

export type ArticleStatus = "DRAFT" | "IN_REVIEW" | "PUBLISHED" | "REJECTED" | "ARCHIVED";

/** getArticles()'s ?status= param accepts this in addition to a real ArticleStatus -
 * "ALL" isn't a status an article can actually have (see ArticleStatus above), it just
 * tells the list endpoint to skip the status filter (see ArticleListCreateView.get). */
export type ArticleStatusFilter = ArticleStatus | "ALL";

/** PUBLIC = organization-wide (the default); RESTRICTED = only the owner/creator, an org admin, an
 * override-permission holder, or an explicitly granted user - see backend/knowledge/visibility.py. */
export type Visibility = "PUBLIC" | "RESTRICTED";

/** One user granted access to a RESTRICTED item, on top of its owner/creator - see AccessGrantSerializer. */
export interface AccessGrant {
  grant_id: string;
  user: KnowledgeAuthor;
}

export interface ArticleSummary {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  status: ArticleStatus;
  visibility: Visibility;
  category: CategoryRef | null;
  tags: Tag[];
  author: KnowledgeAuthor | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  /** Series/collections (that the viewer can see) this article is part of - shown on list cards. */
  collection_memberships: CollectionMembership[];
}

export interface ArticleDetail extends ArticleSummary {
  content: string;
  /** Credited alongside `author`, with the same edit/visibility rights - see backend Article.co_authors. */
  co_authors: KnowledgeAuthor[];
  /** Distinct authors of every create/update to this article - see AuthorSerializer/ContributorsMixin. */
  contributors: KnowledgeAuthor[];
  /** Who's been explicitly granted access, on top of the author - meaningful only when visibility is RESTRICTED. */
  restricted_to: AccessGrant[];
  /** This viewer's own Bookmark id if they've bookmarked this article, else null. */
  bookmark_id: string | null;
  /** Every (viewer-visible) collection this article belongs to, with its position and
   * prev/next neighbours - drives the "part of series" stepper on the detail page. */
  collections: CollectionContext[];
}

export interface ArticleRevision {
  id: string;
  title: string;
  content: string;
  edited_by: KnowledgeAuthor | null;
  created_at: string;
}

export interface Answer {
  id: string;
  question_id: string;
  body: string;
  author: KnowledgeAuthor | null;
  is_accepted: boolean;
  created_at: string;
  updated_at: string;
}

export type QuestionStatus = "OPEN" | "ANSWERED" | "SOLVED" | "CLOSED";

export interface QuestionSummary {
  id: string;
  title: string;
  status: QuestionStatus;
  visibility: Visibility;
  tags: Tag[];
  author: KnowledgeAuthor | null;
  answer_count: number;
  has_accepted_answer: boolean;
  promoted_to_article: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuestionDetail extends QuestionSummary {
  body: string;
  co_authors: KnowledgeAuthor[];
  answers: Answer[];
  contributors: KnowledgeAuthor[];
  restricted_to: AccessGrant[];
  bookmark_id: string | null;
}

export type RelatableType = "article" | "question" | "project" | "component" | "failure" | "sop" | "test" | "document";

/** One related-content link chosen on a creation form, sent in the create request's `relations`
 * and saved in the same transaction as the item (backend services.create_with_links). */
export interface CreationRelationInput {
  target_type: RelatableType;
  target_id: string;
  /** Omit for the generic "RELATED" link. */
  relation_type?: string;
}

/** Create-only extras every relatable type's write payload accepts (ignored on update). */
export interface CreationExtrasPayload {
  relations?: CreationRelationInput[];
}

/** For types linked to a project by a relation rather than their own FK (Article/Question/
 * Component/Sop/Document): omitting `visibility` while setting this inherits the project's. */
export interface ProjectLinkPayload extends CreationExtrasPayload {
  project_id?: string | null;
}

export type SearchResult = {
  type: RelatableType;
  id: string;
  title: string;
  excerpt: string;
  /** Attached files (PDFs) whose text matched the query - untrusted names, render as text. */
  matched_files?: string[];
  /** Articles, SOPs and documents filed under a category; null otherwise. */
  category?: Pick<CategoryRef, "id" | "name"> | null;
  /** Series/collections (that the viewer can see) this result is part of. */
  collection_memberships?: CollectionMembership[];
};

/** One series/collection a list or search row belongs to (backend collection_memberships_for). */
export interface CollectionMembership {
  id: string;
  title: string;
  mode: "SERIES" | "FOLDER";
}

export interface KnowledgeRelation {
  id: string;
  relation_type: string;
  /** Direction-aware display verb (e.g. "USES" from the source's side, "USED_IN" from the target's;
   * backend/knowledge/relationships.py) - show this, not relation_type. Falls back to the
   * symmetric "RELATED". */
  relation_label: string;
  other_type: RelatableType;
  other_id: string;
  other_title: string | null;
  created_at: string;
}

/** Shape shared by every X AttachmentSerializer (Article/Question/Project/Component/Failure/Sop) - identical fields. */
export interface KnowledgeAttachment {
  id: string;
  file: StoredFile;
  uploaded_by: KnowledgeAuthor | null;
  created_at: string;
}

// --- Engineering domain -----------------------------------------------------
// No draft/review workflow, but each type carries `visibility` (same RESTRICTED rule as
// Article/Question/Document - backend/knowledge/visibility.py).

export type ProjectStatus = "ACTIVE" | "ON_HOLD" | "COMPLETED";

export interface ProjectSummary {
  id: string;
  name: string;
  status: ProjectStatus;
  visibility: Visibility;
  tags: Tag[];
  created_by: KnowledgeAuthor | null;
  created_at: string;
  updated_at: string;
  /** Plain-text snippet of the markdown description ("" when there is none). */
  excerpt: string;
}

/** A row of GET /knowledge/projects/ - the summary plus what the viewer can see linked to it. */
export interface ProjectCard extends ProjectSummary {
  test_count: number;
  failure_count: number;
  /** The creator plus the creators of its related items, most involved first - capped (see collaborator_count). */
  collaborators: KnowledgeAuthor[];
  /** Total collaborators, including any beyond the capped `collaborators` list. */
  collaborator_count: number;
}

export interface ProjectDetail extends ProjectSummary {
  description: string;
  contributors: KnowledgeAuthor[];
  restricted_to: AccessGrant[];
  bookmark_id: string | null;
}

export type ComponentStatus = "CERTIFIED" | "TESTING" | "DEPRECATED";

/** The workshop inventory sheet's two tabs. */
export type InventoryType = "MECHANICAL" | "ELECTRICAL";
export type ComponentCondition = "NEW" | "GOOD" | "FAIR" | "WORN" | "NEEDS_REPAIR" | "BROKEN";
/** IN_STOCK/LOW_STOCK/MISSING follow the quantity unless set by hand; ON_ORDER/RETIRED are only
 * set by a person (backend derive_stock_status). */
export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "MISSING" | "ON_ORDER" | "RETIRED";

/** Components' own category list - separate from the knowledge Category. */
export interface ComponentCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  component_count: number;
}

export interface ComponentCategoryRef {
  id: string;
  name: string;
  slug: string;
}

/** Where a component lives in the workshop (the sheet's "Grid Location"). */
export interface StorageLocation {
  id: string;
  name: string;
  description: string;
  component_count: number;
}

export interface StorageLocationRef {
  id: string;
  name: string;
}

export interface InventorySummaryCounts {
  total: number;
  /** Keyed by StockStatus, plus UNTRACKED for components whose stock was never set. */
  by_status: Record<StockStatus | "UNTRACKED", number>;
}

export interface InventorySummary extends InventorySummaryCounts {
  by_category: (InventorySummaryCounts & { category: string | null })[];
}

export interface ComponentSpecRow {
  label: string;
  value: string;
}

export interface ComponentSummary {
  id: string;
  name: string;
  category: ComponentCategoryRef | null;
  photo: StoredFileRef | null;
  manufacturer: string;
  part_number: string;
  /** External reference - a datasheet, vendor/purchase page, etc. */
  link: string;
  /** Workshop inventory count on hand. */
  quantity_available: number;
  /** Engineering status - "" when not applicable (e.g. a workshop tool). */
  status: ComponentStatus | "";
  inventory_type: InventoryType | "";
  location: StorageLocationRef | null;
  unit: string;
  condition: ComponentCondition | "";
  /** "" = inventory never tracked for this component. */
  stock_status: StockStatus | "";
  min_quantity: number | null;
  specifications: ComponentSpecRow[];
  visibility: Visibility;
  tags: Tag[];
  created_by: KnowledgeAuthor | null;
  updated_by: KnowledgeAuthor | null;
  created_at: string;
  updated_at: string;
}

export interface ComponentDetail extends ComponentSummary {
  summary: string;
  inventory_notes: string;
  contributors: KnowledgeAuthor[];
  restricted_to: AccessGrant[];
  bookmark_id: string | null;
}

export type FailureSeverity = "LOW" | "MEDIUM" | "HIGH";
export type FailureStatus = "UNDER_INVESTIGATION" | "RESOLVED";

export interface FailureSummary {
  id: string;
  title: string;
  component: ComponentSummary | null;
  project: ProjectSummary | null;
  aircraft: string;
  date: string | null;
  severity: FailureSeverity;
  status: FailureStatus;
  visibility: Visibility;
  created_by: KnowledgeAuthor | null;
  created_at: string;
  updated_at: string;
}

export interface FailureDetail extends FailureSummary {
  summary: string;
  root_cause: string;
  corrective_action: string;
  preventive_action: string;
  contributors: KnowledgeAuthor[];
  restricted_to: AccessGrant[];
  bookmark_id: string | null;
}

export interface SopSummary {
  id: string;
  title: string;
  category: CategoryRef | null;
  mandatory: boolean;
  visibility: Visibility;
  tags: Tag[];
  created_by: KnowledgeAuthor | null;
  created_at: string;
  updated_at: string;
  /** Series/collections (that the viewer can see) this SOP is part of - shown in the SOP list. */
  collection_memberships: CollectionMembership[];
}

export interface SopDetail extends SopSummary {
  safety_notes: string;
  content: string;
  co_authors: KnowledgeAuthor[];
  contributors: KnowledgeAuthor[];
  restricted_to: AccessGrant[];
  bookmark_id: string | null;
  /** Same as ArticleDetail.collections - every viewer-visible series/folder containing this SOP. */
  collections: CollectionContext[];
}

/** One entry in a Collection - a pointer at existing content (SOP, article, ...). */
export interface CollectionItemRef {
  id: string;
  order: number;
  phase_title: string | null;
  note: string | null;
  content: CollectionContentRef | null;
  created_at: string;
}

/** The minimal content summary CollectionItemSerializer embeds for navigation. */
export interface CollectionContentRef {
  id: string;
  /** The model_name key ('sop', 'article', ...). */
  type: string;
  title: string;
  /** Only present on types that have one (e.g. articles carry DRAFT/PUBLISHED/...). */
  status?: string;
}

/** Which list page(s) a collection is shelved on - SOPs page (SOP/MIXED),
 * Knowledge page (ARTICLE/MIXED). Not a limit on what it may hold. */
export type CollectionScope = "SOP" | "ARTICLE" | "MIXED";

/** A topic grouping (FOLDER) or ordered phase series (SERIES) over existing content. */
export interface CollectionSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  mode: "SERIES" | "FOLDER";
  content_scope: CollectionScope;
  visibility: Visibility;
  category: CategoryRef | null;
  tags: Tag[];
  created_by: KnowledgeAuthor | null;
  item_count: number;
  created_at: string;
  updated_at: string;
}

export interface CollectionDetail extends CollectionSummary {
  /** Viewer-scoped items in collection order (hidden/unreadable content is omitted). */
  items: CollectionItemRef[];
}

/** A detail-page payload's "part of series" block - see services.collections_context_for. */
export interface CollectionContext {
  id: string;
  title: string;
  slug: string;
  mode: "SERIES" | "FOLDER";
  content_scope: CollectionScope;
  /** 1-based position of *this item* among the nodes this viewer can see. */
  position: number;
  total: number;
  phase_title: string | null;
  prev_item: CollectionContentRef | null;
  next_item: CollectionContentRef | null;
  items: CollectionContentRef[];
}

export type TestType =
  "FLIGHT" | "THRUST" | "STRUCTURAL" | "ELECTRICAL" | "GROUND" | "SOFTWARE" | "CALIBRATION" | "EXPERIMENT" | "OTHER";
export type TestRunStatus = "PLANNED" | "IN_PROGRESS" | "COMPLETED";
export type TestPassFail = "PASS" | "FAIL" | "PARTIAL" | "NOT_APPLICABLE" | "";

export interface TestSummary {
  id: string;
  title: string;
  test_type: TestType;
  date: string | null;
  location: string;
  project: ProjectSummary | null;
  status: TestRunStatus;
  pass_fail: TestPassFail;
  visibility: Visibility;
  tags: Tag[];
  created_by: KnowledgeAuthor | null;
  created_at: string;
  updated_at: string;
}

export interface TestDetail extends TestSummary {
  objective: string;
  configuration: string;
  procedure: string;
  results: string;
  conclusion: string;
  contributors: KnowledgeAuthor[];
  restricted_to: AccessGrant[];
  bookmark_id: string | null;
}

export type DocType =
  | "COMPETITION_REPORT"
  | "TECHNICAL_REPORT"
  | "RESEARCH_PAPER"
  | "DATASHEET"
  | "MANUAL"
  | "REGULATION"
  | "PRESENTATION"
  | "TRAINING_MATERIAL"
  | "REFERENCE"
  | "OTHER";
export type DocumentSource = "INTERNAL" | "EXTERNAL";

export interface DocumentSummary {
  id: string;
  title: string;
  doc_type: DocType;
  source: DocumentSource;
  author: string;
  organization: string;
  publication_date: string | null;
  url: string;
  file: StoredFile | null;
  category: CategoryRef | null;
  tags: Tag[];
  visibility: Visibility;
  created_by: KnowledgeAuthor | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  description: string;
  contributors: KnowledgeAuthor[];
  restricted_to: AccessGrant[];
  bookmark_id: string | null;
}

/** One row of GET /knowledge/bookmarks/ - deliberately thin (no full Summary
 * shape per type) since a bookmarks list only ever needs to link out. */
export interface BookmarkEntry {
  id: string;
  type: RelatableType;
  object_id: string;
  title: string | null;
  created_at: string;
}

// --- User profile -----------------------------------------------------------

export type ContributionType =
  "course" | "article" | "question" | "answer" | "project" | "component" | "failure" | "sop" | "test" | "document";

/** One row of GET /knowledge/leaderboard/ - see knowledge/scoring.py's CONTRIBUTION_POINTS table. */
export interface LeaderboardEntry {
  user: KnowledgeAuthor;
  score: number;
}

/** Query param for GET /knowledge/leaderboard/ and UserProfile.periods: "month"/"year" are calendar
 * to-date, "all" is lifetime (backend knowledge/services.py's period_since). */
export type ContributionPeriod = "month" | "year" | "all";

export interface ContributionPeriodStat {
  /** The same weighted score the leaderboard sorts by - see knowledge/scoring.py's CONTRIBUTION_POINTS table. */
  score: number;
  /** 1-indexed standing among total_members for this window, or null if this user has no scored activity in it yet. */
  rank: number | null;
}

export interface UserProfile {
  id: string;
  first_name: string;
  last_name: string;
  /** null unless visible to the viewer - same rule as KnowledgeAuthor.email. */
  email: string | null;
  title: string;
  username: string | null;
  profile_picture: StoredFileRef | null;
  date_joined: string;
  /** One count per ContributionType, plus accepted_answers (a subset of "answer", not a separate contribution type of its own). */
  stats: Record<ContributionType, number> & { accepted_answers: number };
  periods: Record<ContributionPeriod, ContributionPeriodStat>;
  /** Org member count - the denominator for periods[x].rank's "#N of total_members" display. */
  total_members: number;
}

// --- Training -----------------------------------------------------------
// See backend/training/models.py. Course mirrors Article's 5-state workflow (REJECTED included)
// and has `visibility` (PUBLIC/RESTRICTED) combined with status-based gating
// (training/views.py's _ensure_course_visible).

export type CourseStatus = "DRAFT" | "IN_REVIEW" | "PUBLISHED" | "REJECTED" | "ARCHIVED";
export type CourseStatusFilter = CourseStatus | "ALL";
export type CourseDifficulty = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type LessonType = "TEXT" | "VIDEO" | "DOCUMENT" | "EXTERNAL" | "EXERCISE";
export type CourseResourceType = "EXTERNAL_LINK" | "STORED_FILE";
export type CourseResourceProvider = "GOOGLE_DRIVE" | "YOUTUBE" | "VIMEO" | "GITHUB" | "WEBSITE" | "OTHER" | "";

export interface CourseCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  course_count: number;
}

export interface CourseSummary {
  id: string;
  title: string;
  slug: string;
  short_description: string;
  cover_image: StoredFileRef | null;
  category: CourseCategory | null;
  difficulty: CourseDifficulty;
  estimated_minutes: number;
  status: CourseStatus;
  visibility: Visibility;
  author: KnowledgeAuthor | null;
  co_authors: KnowledgeAuthor[];
  module_count: number;
  lesson_count: number;
  enrollment_count: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface LessonSummary {
  id: string;
  title: string;
  short_description: string;
  lesson_type: LessonType;
  order: number;
  estimated_minutes: number;
  is_required: boolean;
}

export interface CourseModule {
  id: string;
  title: string;
  description: string;
  order: number;
  estimated_minutes: number;
  lessons: LessonSummary[];
}

export interface CourseDetail extends CourseSummary {
  description: string;
  modules: CourseModule[];
  restricted_to: AccessGrant[];
}

export interface LearningObjective {
  id: string;
  text: string;
  order: number;
}

export interface CourseResource {
  id: string;
  title: string;
  description: string;
  resource_type: CourseResourceType;
  provider: CourseResourceProvider;
  url: string;
  stored_file: StoredFile | null;
  is_primary: boolean;
  order: number;
  created_by: KnowledgeAuthor | null;
  created_at: string;
}

/** A lesson's pointer to an existing Knowledge object (not a RelatableType-
 * shaped generic relation - see backend/training/models.py's
 * LessonKnowledgeReference docstring for why this is its own mechanism). */
export type KnowledgeReferenceType = RelatableType;

export interface LessonKnowledgeReferenceEntry {
  id: string;
  content_type_name: KnowledgeReferenceType;
  object_id: string;
  title: string | null;
  note: string;
  order: number;
  created_by: KnowledgeAuthor | null;
  created_at: string;
}

export interface LessonDetail {
  id: string;
  module_id: string;
  course_id: string;
  title: string;
  short_description: string;
  lesson_type: LessonType;
  content: string;
  order: number;
  estimated_minutes: number;
  is_required: boolean;
  objectives: LearningObjective[];
  resources: CourseResource[];
  knowledge_references: LessonKnowledgeReferenceEntry[];
  created_at: string;
  updated_at: string;
}

export type CourseEnrollmentStatus = "IN_PROGRESS" | "COMPLETED";

export interface CourseEnrollment {
  id: string;
  course: CourseSummary;
  status: CourseEnrollmentStatus;
  enrolled_at: string;
  completed_at: string | null;
}

export interface CourseProgress {
  enrolled: boolean;
  status: CourseEnrollmentStatus | null;
  percent: number;
  completed_lessons: number;
  total_lessons: number;
  completed_required_lessons: number;
  total_required_lessons: number;
  next_lesson_id: string | null;
  completed_lesson_ids: string[];
}

export interface CourseStats {
  total_enrolled: number;
  active: number;
  completed: number;
  completion_rate: number;
}

export interface TrainingStats {
  courses_by_status: Record<CourseStatus, number>;
  total_learners: number;
  active_learners: number;
  completed_learners: number;
  most_popular_courses: Array<{ id: string; title: string; enrolled: number }>;
}

/** Every relatable type, plus training courses - see backend/knowledge/trash.py registry(). */
export type TrashType = RelatableType | "course";

export interface TrashedItem {
  type: TrashType;
  id: string;
  title: string;
  deleted_at: string;
  deleted_by: KnowledgeAuthor | null;
  /** When the nightly purge deletes it for good. */
  purge_at: string;
}

export type ShareableType = "article" | "sop";

/** A public link as its creator / a share_link.manage holder sees it. */
export interface ShareLinkEntry {
  id: string;
  type: ShareableType;
  object_id: string;
  target_title: string | null;
  label: string;
  /** Goes after /s/ in the public URL - see publicShareUrl(). */
  token: string;
  created_by: KnowledgeAuthor | null;
  created_at: string;
  /** null = never expires. */
  expires_at: string | null;
  revoked_at: string | null;
  view_count: number;
  last_viewed_at: string | null;
  /** Not revoked and not expired. */
  is_active: boolean;
}

export interface PublicShareAttachment {
  id: string;
  original_filename: string;
  content_type: string;
  size: number;
}

/** What /s/<token> renders - no login. */
export interface PublicShare {
  type: ShareableType;
  title: string;
  excerpt: string;
  content: string;
  safety_notes: string;
  author_name: string | null;
  updated_at: string;
  organization_name: string;
  expires_at: string | null;
  attachments: PublicShareAttachment[];
}
