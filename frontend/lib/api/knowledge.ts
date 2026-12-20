import { apiJson, apiVoid } from "./client";
import type {
  Answer,
  ArticleDetail,
  ArticleRevision,
  ArticleStatusFilter,
  ArticleSummary,
  Category,
  ContributionPeriod,
  ContributionType,
  KnowledgeAttachment,
  KnowledgeAuthor,
  KnowledgeRelation,
  LeaderboardEntry,
  Paginated,
  ProjectLinkPayload,
  QuestionDetail,
  QuestionSummary,
  RelatableType,
  SearchResult,
  Tag,
  UserProfile,
  Visibility,
} from "./types";

// Every list endpoint returns a paginated {count, next, previous, results} envelope
// (backend/config/pagination.py); these wrappers unwrap .results and return a bare array, so
// they cover page 1 only (20 items). Screens needing real paging (search results, admin
// settings) handle it elsewhere.
export function getCategories(): Promise<Category[]> {
  return apiJson<Paginated<Category>>("/api/v1/knowledge/categories/").then((data) => data.results);
}

export function createCategory(payload: { name: string; description?: string }): Promise<Category> {
  return apiJson<Category>("/api/v1/knowledge/categories/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateCategory(id: string, payload: { name?: string; description?: string }): Promise<Category> {
  return apiJson<Category>(`/api/v1/knowledge/categories/${id}/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteCategory(id: string): Promise<void> {
  return apiVoid(`/api/v1/knowledge/categories/${id}/`, { method: "DELETE" });
}

export function getTags(): Promise<Tag[]> {
  return apiJson<Paginated<Tag>>("/api/v1/knowledge/tags/").then((data) => data.results);
}

export function createTag(name: string): Promise<Tag> {
  return apiJson<Tag>("/api/v1/knowledge/tags/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

export function deleteTag(id: string): Promise<void> {
  return apiVoid(`/api/v1/knowledge/tags/${id}/`, { method: "DELETE" });
}

export type SearchSort = "relevance" | "newest" | "oldest";

export type SearchCounts = Record<RelatableType, number>;

export interface SearchPage {
  results: SearchResult[];
  hasMore: boolean;
  /** Per-type totals for the query, unaffected by `type` - lets a filter list show every option's count from one request. */
  counts: SearchCounts;
}

function runSearch(params: URLSearchParams): Promise<SearchPage & { tag: Tag | null }> {
  return apiJson<{ tag: Tag | null; results: SearchResult[]; has_more: boolean; counts: SearchCounts }>(
    `/api/v1/knowledge/search/?${params.toString()}`,
  ).then((data) => ({ tag: data.tag, results: data.results, hasMore: data.has_more, counts: data.counts }));
}

export function searchKnowledge(
  query: string,
  type?: RelatableType,
  page = 1,
  sort: SearchSort = "relevance",
): Promise<SearchPage> {
  const params = new URLSearchParams({ q: query, page: String(page), sort });
  if (type) params.set("type", type);
  return runSearch(params);
}

/** Results-only search for dropdowns and pickers (GlobalSearch, @-mentions, relation
 * pickers) - skips the per-type counts (?counts=false), which saves the backend eight COUNT
 * queries per keystroke. Use searchKnowledge where the counts are shown. */
export function quickSearch(query: string, type?: RelatableType): Promise<Omit<SearchPage, "counts">> {
  const params = new URLSearchParams({ q: query, counts: "false" });
  if (type) params.set("type", type);
  return apiJson<{ results: SearchResult[]; has_more: boolean }>(`/api/v1/knowledge/search/?${params.toString()}`).then(
    (data) => ({ results: data.results, hasMore: data.has_more }),
  );
}

/** Everything tagged with `tagId` across every taggable type; same endpoint, pagination and
 * visibility rules as searchKnowledge, keyed by tag (backend SearchView doubles as this
 * endpoint). `sort` defaults to "newest" since a tag-only request has no relevance score. */
export function getItemsByTag(
  tagId: string,
  type?: RelatableType,
  page = 1,
  sort: SearchSort = "newest",
): Promise<SearchPage & { tag: Tag | null }> {
  const params = new URLSearchParams({ tag: tagId, page: String(page), sort });
  if (type) params.set("type", type);
  return runSearch(params);
}

export function getArticles(status?: ArticleStatusFilter): Promise<ArticleSummary[]> {
  const query = status ? `?status=${status}` : "";
  return apiJson<Paginated<ArticleSummary>>(`/api/v1/knowledge/articles/${query}`).then((data) => data.results);
}

/** Newest articles in one status with the total, only the viewer's own when `mine` is set (a
 * reviewer otherwise gets everyone's). */
export function getArticlePage(filters: {
  status: ArticleStatusFilter;
  mine?: boolean;
  pageSize?: number;
}): Promise<Paginated<ArticleSummary>> {
  const params = new URLSearchParams({ status: filters.status });
  if (filters.mine) params.set("mine", "true");
  if (filters.pageSize) params.set("page_size", String(filters.pageSize));
  return apiJson<Paginated<ArticleSummary>>(`/api/v1/knowledge/articles/?${params.toString()}`);
}

/** Published article count via the pagination envelope's `count` - ?page_size=1
 * so only one row is actually fetched. Used by the Dashboard's stat card. */
export function getArticleCount(): Promise<number> {
  return apiJson<Paginated<ArticleSummary>>("/api/v1/knowledge/articles/?page_size=1").then((data) => data.count);
}

export function getArticle(id: string): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>(`/api/v1/knowledge/articles/${id}/`);
}

export interface ArticleWritePayload extends ProjectLinkPayload {
  co_author_ids?: string[];
  title?: string;
  excerpt?: string;
  content?: string;
  category_id?: string | null;
  tag_names?: string[];
  visibility?: Visibility;
}

export function createArticle(payload: ArticleWritePayload): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>("/api/v1/knowledge/articles/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateArticle(id: string, payload: ArticleWritePayload): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>(`/api/v1/knowledge/articles/${id}/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function submitArticle(id: string): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>(`/api/v1/knowledge/articles/${id}/submit/`, { method: "POST" });
}

export function publishArticle(id: string): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>(`/api/v1/knowledge/articles/${id}/publish/`, { method: "POST" });
}

export function rejectArticle(id: string, reason?: string): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>(`/api/v1/knowledge/articles/${id}/reject/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: reason ?? "" }),
  });
}

export function archiveArticle(id: string): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>(`/api/v1/knowledge/articles/${id}/archive/`, { method: "POST" });
}

export function unarchiveArticle(id: string): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>(`/api/v1/knowledge/articles/${id}/unarchive/`, { method: "POST" });
}

export function getArticleRevisions(id: string): Promise<ArticleRevision[]> {
  return apiJson<ArticleRevision[]>(`/api/v1/knowledge/articles/${id}/revisions/`);
}

/** Brings back a revision's title and content (recorded as a new revision). */
export function restoreArticleRevision(id: string, revisionId: string): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>(`/api/v1/knowledge/articles/${id}/revisions/${revisionId}/restore/`, {
    method: "POST",
  });
}

export function deleteArticle(id: string): Promise<void> {
  return apiVoid(`/api/v1/knowledge/articles/${id}/`, { method: "DELETE" });
}

export function getQuestions(): Promise<QuestionSummary[]> {
  return apiJson<Paginated<QuestionSummary>>("/api/v1/knowledge/questions/").then((data) => data.results);
}

/** Count of OPEN questions via the pagination envelope's `count` - ?page_size=1
 * so only one row is actually fetched. Used by the Dashboard's stat card. */
export function getOpenQuestionCount(): Promise<number> {
  return apiJson<Paginated<QuestionSummary>>("/api/v1/knowledge/questions/?status=OPEN&page_size=1").then(
    (data) => data.count,
  );
}

export function getQuestion(id: string): Promise<QuestionDetail> {
  return apiJson<QuestionDetail>(`/api/v1/knowledge/questions/${id}/`);
}

export interface QuestionWritePayload extends ProjectLinkPayload {
  title?: string;
  body?: string;
  tag_names?: string[];
  visibility?: Visibility;
  co_author_ids?: string[];
}

export function createQuestion(payload: QuestionWritePayload & { title: string }): Promise<QuestionDetail> {
  return apiJson<QuestionDetail>("/api/v1/knowledge/questions/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateQuestion(id: string, payload: QuestionWritePayload): Promise<QuestionDetail> {
  return apiJson<QuestionDetail>(`/api/v1/knowledge/questions/${id}/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteQuestion(id: string): Promise<void> {
  return apiVoid(`/api/v1/knowledge/questions/${id}/`, { method: "DELETE" });
}

export function createAnswer(questionId: string, body: string): Promise<Answer> {
  return apiJson<Answer>(`/api/v1/knowledge/questions/${questionId}/answers/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  });
}

export function updateAnswer(id: string, body: string): Promise<Answer> {
  return apiJson<Answer>(`/api/v1/knowledge/answers/${id}/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  });
}

export function deleteAnswer(id: string): Promise<void> {
  return apiVoid(`/api/v1/knowledge/answers/${id}/`, { method: "DELETE" });
}

export function acceptAnswer(questionId: string, answerId: string | null): Promise<QuestionDetail> {
  return apiJson<QuestionDetail>(`/api/v1/knowledge/questions/${questionId}/accept/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answer_id: answerId }),
  });
}

export function closeQuestion(id: string): Promise<QuestionDetail> {
  return apiJson<QuestionDetail>(`/api/v1/knowledge/questions/${id}/close/`, { method: "POST" });
}

export function reopenQuestion(id: string): Promise<QuestionDetail> {
  return apiJson<QuestionDetail>(`/api/v1/knowledge/questions/${id}/reopen/`, { method: "POST" });
}

export function promoteQuestion(id: string): Promise<ArticleDetail> {
  return apiJson<ArticleDetail>(`/api/v1/knowledge/questions/${id}/promote/`, { method: "POST" });
}

export function getRelations(type: RelatableType, id: string): Promise<KnowledgeRelation[]> {
  return apiJson<KnowledgeRelation[]>(`/api/v1/knowledge/${type}s/${id}/relations/`);
}

export function createRelation(payload: {
  source_type: RelatableType;
  source_id: string;
  target_type: RelatableType;
  target_id: string;
  /** Omit for a plain generic "RELATED" link (the default) - see
   * RELATIONSHIP_DEFINITIONS in lib/knowledgeTypes.ts for the valid verbs
   * between any two given types. */
  relation_type?: string;
}): Promise<KnowledgeRelation> {
  return apiJson<KnowledgeRelation>("/api/v1/knowledge/relations/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Changes a link's relationship type, picked from `from_type`/`from_id`'s own
 * side (whichever item's page the viewer is on) - so a reverse verb like
 * USED_IN works the same as a forward one. */
export function updateRelation(
  id: string,
  payload: { from_type: RelatableType; from_id: string; relation_type: string },
): Promise<KnowledgeRelation> {
  return apiJson<KnowledgeRelation>(`/api/v1/knowledge/relations/${id}/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteRelation(id: string): Promise<void> {
  return apiVoid(`/api/v1/knowledge/relations/${id}/`, { method: "DELETE" });
}

/** Every user in the caller's organization, for the RESTRICTED-access people picker
 * (RestrictedAccessPicker.tsx). Not rbac.getUsers(), which needs user.manage. */
export function getOrgMembers(): Promise<KnowledgeAuthor[]> {
  return apiJson<Paginated<KnowledgeAuthor>>("/api/v1/knowledge/org-members/").then((data) => data.results);
}

export function getArticleAttachments(articleId: string): Promise<KnowledgeAttachment[]> {
  return apiJson<KnowledgeAttachment[]>(`/api/v1/knowledge/articles/${articleId}/attachments/`);
}

export function addArticleAttachment(articleId: string, fileId: string): Promise<KnowledgeAttachment> {
  return apiJson<KnowledgeAttachment>(`/api/v1/knowledge/articles/${articleId}/attachments/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_id: fileId }),
  });
}

export function removeArticleAttachment(articleId: string, attachmentId: string): Promise<void> {
  return apiVoid(`/api/v1/knowledge/articles/${articleId}/attachments/${attachmentId}/`, { method: "DELETE" });
}

export function getQuestionAttachments(questionId: string): Promise<KnowledgeAttachment[]> {
  return apiJson<KnowledgeAttachment[]>(`/api/v1/knowledge/questions/${questionId}/attachments/`);
}

export function addQuestionAttachment(questionId: string, fileId: string): Promise<KnowledgeAttachment> {
  return apiJson<KnowledgeAttachment>(`/api/v1/knowledge/questions/${questionId}/attachments/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_id: fileId }),
  });
}

export function removeQuestionAttachment(questionId: string, attachmentId: string): Promise<void> {
  return apiVoid(`/api/v1/knowledge/questions/${questionId}/attachments/${attachmentId}/`, { method: "DELETE" });
}

// --- User profile -------------------------------------------------------------

export function getUserProfile(id: string): Promise<UserProfile> {
  return apiJson<UserProfile>(`/api/v1/knowledge/users/${encodeURIComponent(id)}/`);
}

/** `T` is the summary type for whichever `type` you pass (e.g. ArticleSummary
 * for "article", Answer for "answer") - the backend returns a different shape
 * per type, so the caller picks the right one at the call site. */
export function getUserContributions<T>(id: string, type: ContributionType, page = 1): Promise<Paginated<T>> {
  const params = new URLSearchParams({ type, page: String(page) });
  return apiJson<Paginated<T>>(`/api/v1/knowledge/users/${id}/contributions/?${params.toString()}`);
}

/** Org-scoped "Top Contributors" leaderboard, sorted descending, capped at
 * the backend's own top-20 - see knowledge/scoring.py's CONTRIBUTION_POINTS
 * table. Powers the Dashboard's "Top Contributors" card. */
export function getLeaderboard(period: ContributionPeriod = "all"): Promise<LeaderboardEntry[]> {
  return apiJson<LeaderboardEntry[]>(`/api/v1/knowledge/leaderboard/?period=${period}`);
}
