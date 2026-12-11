"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { Attachments } from "@/components/knowledge/Attachments";
import { CoAuthorsByline } from "@/components/knowledge/CoAuthorsByline";
import { CollectionMembershipLine } from "@/components/knowledge/CollectionMembershipLine";
import { ContributorsRow } from "@/components/knowledge/Contributors";
import { RelatedContent } from "@/components/knowledge/RelatedContent";
import { RevisionCompareModal } from "@/components/knowledge/RevisionCompareModal";
import { SeriesStepper } from "@/components/knowledge/SeriesStepper";
import { StatusPill } from "@/components/knowledge/StatusPill";
import { TableOfContents } from "@/components/knowledge/TableOfContents";
import { Avatar } from "@/components/ui/Avatar";
import { BookmarkButton } from "@/components/ui/BookmarkButton";
import { Button } from "@/components/ui/Button";
import { CategoryBadge } from "@/components/ui/CategoryBadge";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { DetailMessage } from "@/components/ui/DetailMessage";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { Markdown } from "@/components/ui/Markdown";
import { Modal } from "@/components/ui/Modal";
import { ShareButton } from "@/components/ui/ShareButton";
import { DetailPageSkeleton } from "@/components/ui/Skeleton";
import { TagChip } from "@/components/ui/TagChip";
import { UpdatedBadge } from "@/components/ui/UpdatedBadge";
import { Link, useRouter } from "@/i18n/navigation";
import {
  archiveArticle,
  deleteArticle,
  getArticle,
  getArticleRevisions,
  publishArticle,
  rejectArticle,
  submitArticle,
  unarchiveArticle,
} from "@/lib/api/knowledge";
import type { ArticleDetail, ArticleRevision } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useHasPermission } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/datetime";
import { errorMessage } from "@/lib/errors";
import { formatPersonName } from "@/lib/format";
import { extractHeadings } from "@/lib/toc";
import { RELATED_COLLAPSED_KEY, TOC_COLLAPSED_KEY, usePersistentFlag } from "@/lib/usePersistentFlag";
import { useResource } from "@/lib/useResource";
import { useMeasuredSlide } from "@/lib/useSlideTransition";

export default function ArticleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("knowledge.article");
  const tRevisions = useTranslations("knowledge.article.revisions");
  const { user } = useAuth();
  const router = useRouter();
  const canUpdateAny = useHasPermission("article.update");
  const canDeleteAny = useHasPermission("article.delete");
  const canPublish = useHasPermission("article.publish");
  const canReview = useHasPermission("article.review");
  const canArchive = useHasPermission("article.archive");

  const { data: article, setData: setArticle, notFound } = useResource(id, getArticle);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [revisions, setRevisions] = useState<ArticleRevision[] | null>(null);
  const [compareIndex, setCompareIndex] = useState<number | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tocCollapsed, setTocCollapsed] = usePersistentFlag(TOC_COLLAPSED_KEY);
  const [relatedCollapsed, setRelatedCollapsed] = usePersistentFlag(RELATED_COLLAPSED_KEY);
  // Folding a panel moves the body (the TOC's width goes to it): it glides over instead of
  // jumping, while the panel itself fades in at its new size (animate-panel-in-* in globals.css).
  const bodyColumn = useRef<HTMLDivElement>(null);
  const captureBody = useMeasuredSlide(bodyColumn, `${tocCollapsed}-${relatedCollapsed}`);
  function changeTocCollapsed(next: boolean) {
    captureBody();
    setTocCollapsed(next);
  }
  function changeRelatedCollapsed(next: boolean) {
    captureBody();
    setRelatedCollapsed(next);
  }

  useEffect(() => {
    if (!article) return;
    getArticleRevisions(article.id)
      .then(setRevisions)
      .catch((err) => setActionError(errorMessage(err)));
    // Only the article's id matters here - re-running this on every setArticle()
    // from the action handlers below would refetch revisions that haven't changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article?.id]);

  const headings = useMemo(() => (article ? extractHeadings(article.content) : []), [article]);

  if (notFound) {
    return <DetailMessage error>{t("notFound")}</DetailMessage>;
  }
  if (!article) {
    return <DetailPageSkeleton withToc headerActions={4} />;
  }

  // Co-authors share the author's edit/submit rights (backend visibility.is_owner_of).
  const isAuthor = user?.id === article.author?.id || article.co_authors.some((coAuthor) => coAuthor.id === user?.id);
  const canEdit = isAuthor || canUpdateAny;
  // Archived is frozen even for someone who otherwise holds a blanket
  // article.update override - see update_article()'s own matching check in
  // backend/knowledge/services.py. Only gates the edit-content action; the
  // Attachments/RelatedContent sections below keep using canEdit as-is,
  // since the backend doesn't restrict those by status (yet).
  const canEditContent = canEdit && article.status !== "ARCHIVED";
  // Restoring is an edit (services.restore_article_revision goes through
  // update_article), so it follows the same rule: owners only before
  // publishing, article.update holders at any time, nobody while archived.
  const canRestore = canEditContent && (canUpdateAny || ["DRAFT", "IN_REVIEW", "REJECTED"].includes(article.status));
  const canDelete = (isAuthor && article.status === "DRAFT") || canDeleteAny;
  const canSubmit = isAuthor && (article.status === "DRAFT" || article.status === "REJECTED");
  const canPublishNow = canPublish && (article.status === "DRAFT" || article.status === "IN_REVIEW");
  const canRejectNow = canReview && article.status === "IN_REVIEW";
  const canArchiveNow = canArchive && article.status === "PUBLISHED";
  const canUnarchiveNow = canArchive && article.status === "ARCHIVED";
  const authorName = formatPersonName(article.author);
  // A folded-away side panel hands its width to the body instead of leaving
  // a gap beside an 800px column.
  const isWide = (headings.length > 0 && tocCollapsed) || relatedCollapsed;
  const docId = `ART-${article.id.slice(0, 8).toUpperCase()}`;

  async function handleSubmit() {
    setIsWorking(true);
    setActionError(null);
    try {
      setArticle(await submitArticle(article!.id));
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setIsWorking(false);
    }
  }

  async function handlePublish() {
    setIsWorking(true);
    setActionError(null);
    try {
      setArticle(await publishArticle(article!.id));
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setIsWorking(false);
    }
  }

  async function handleReject() {
    setActionError(null);
    try {
      setArticle(await rejectArticle(article!.id, rejectReason.trim()));
      setRejectReason("");
    } catch (err) {
      setActionError(errorMessage(err));
    }
  }

  async function handleArchive() {
    setActionError(null);
    try {
      setArticle(await archiveArticle(article!.id));
    } catch (err) {
      setActionError(errorMessage(err));
    }
  }

  async function handleUnarchive() {
    setIsWorking(true);
    setActionError(null);
    try {
      setArticle(await unarchiveArticle(article!.id));
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setIsWorking(false);
    }
  }

  function handleRevisionRestored(restored: ArticleDetail) {
    setArticle(restored);
    getArticleRevisions(restored.id)
      .then(setRevisions)
      .catch((err) => setActionError(errorMessage(err)));
  }

  async function handleDelete() {
    setActionError(null);
    try {
      await deleteArticle(article!.id);
      router.push("/knowledge");
    } catch (err) {
      setActionError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col lg:flex-row gap-8 items-start">
      <TableOfContents headings={headings} collapsed={tocCollapsed} onCollapsedChange={changeTocCollapsed} />

      <div ref={bodyColumn} className={`flex-1 w-full min-w-0 space-y-6 ${isWide ? "" : "max-w-[800px]"}`}>
        <Link
          href="/knowledge"
          className="inline-flex items-center gap-1 font-label-caps text-label-caps uppercase text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <Icon name="arrow_back" size={16} />
          {t("backToKnowledge")}
        </Link>

        <div className="border-t-4 border-primary rounded-t-xl bg-surface pt-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 font-label-caps text-label-caps uppercase text-primary">
                <Icon name="menu_book" size={14} />
                {t("badgeLabel")}
              </span>
              <span className="font-mono-sm text-mono-sm text-on-surface-variant">{docId}</span>
            </div>
            <div className="flex items-center gap-2">
              <BookmarkButton key={article.id} type="article" objectId={article.id} bookmarkId={article.bookmark_id} />
              <ShareButton
                title={article.title}
                publicLink={{
                  type: "article",
                  objectId: article.id,
                  isPublished: article.status === "PUBLISHED",
                  isRestricted: article.visibility === "RESTRICTED",
                }}
              />
              {canEditContent && (
                <Link href={`/knowledge/articles/${article.id}/edit`}>
                  <IconButton icon="edit" variant="secondary" aria-label={t("editButton")} />
                </Link>
              )}
              {canArchiveNow && (
                <IconButton
                  icon="archive"
                  variant="secondary"
                  aria-label={t("archiveButton")}
                  disabled={isWorking}
                  onClick={() => setArchiveOpen(true)}
                />
              )}
              {canDelete && (
                <IconButton
                  icon="delete"
                  variant="danger"
                  aria-label={t("deleteButton")}
                  onClick={() => setDeleteOpen(true)}
                />
              )}
            </div>
          </div>
          <h1 className="font-display text-display text-on-surface">{article.title}</h1>
          {/* Tier 1: status + category - the two things worth a glance,
              both solid/colored pills. Tier 2 (tags) gets its own lighter
              row below instead of sharing this one, so a single category
              doesn't read as just another tag in a flat list. */}
          {/* Published is the normal state, so it gets no pill (same as
              ArticleCard) - only Draft/In review/Rejected/Archived are called out. */}
          {(article.status !== "PUBLISHED" || article.category) && (
            <div className="flex flex-wrap items-center gap-2">
              {article.status !== "PUBLISHED" && <StatusPill status={article.status} />}
              {article.category && <CategoryBadge name={article.category.name} />}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 font-mono-sm text-mono-sm text-on-surface-variant">
            {article.visibility === "RESTRICTED" && (
              <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label-caps text-label-caps uppercase">
                <Icon name="lock" size={12} />
                {t("visibilityRESTRICTED")}
              </span>
            )}
            {authorName && article.author && (
              <Link
                href={`/users/${article.author.id}`}
                className="hover:text-primary hover:underline transition-colors"
              >
                {t("byAuthor", { name: authorName })}
              </Link>
            )}
            <CoAuthorsByline coAuthors={article.co_authors} />
            <UpdatedBadge updatedAt={article.updated_at} createdAt={article.created_at} />
          </div>
          {article.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {article.tags.map((tag) => (
                <TagChip key={tag.id} tag={tag} />
              ))}
            </div>
          )}
          <ContributorsRow contributors={article.contributors} />
          <CollectionMembershipLine collections={article.collections} />
        </div>

        {(canSubmit || canPublishNow || canRejectNow || canUnarchiveNow) && (
          <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-outline-variant">
            {canSubmit && (
              <Button onClick={handleSubmit} disabled={isWorking}>
                {t("submitForReview")}
              </Button>
            )}
            {canPublishNow && (
              <Button onClick={handlePublish} disabled={isWorking}>
                {t("publish")}
              </Button>
            )}
            {canRejectNow && (
              <Button variant="secondary" onClick={() => setRejectOpen(true)} disabled={isWorking}>
                {t("rejectButton")}
              </Button>
            )}
            {canUnarchiveNow && (
              <Button onClick={handleUnarchive} disabled={isWorking}>
                <Icon name="unarchive" size={18} />
                {t("unarchiveButton")}
              </Button>
            )}
          </div>
        )}

        {actionError && (
          <p className="font-body-md text-body-md text-error" role="alert">
            {actionError}
          </p>
        )}

        <Markdown content={article.content} />

        {article.collections.map((context) => (
          <SeriesStepper key={context.id} context={context} />
        ))}

        <Attachments type="article" id={article.id} canEdit={canEdit} />

        {revisions && revisions.length > 0 && (
          <div className="pt-6 border-t border-outline-variant space-y-4">
            <h3 className="font-headline-md text-headline-md text-on-surface">{t("historyModalTitle")}</h3>
            <div className="flex flex-col gap-3">
              {revisions.map((revision, index) => (
                <div key={revision.id} className="flex gap-3 bg-surface p-4 rounded-xl border border-outline-variant">
                  {revision.edited_by ? (
                    <Link href={`/users/${revision.edited_by.id}`} className="shrink-0">
                      <Avatar person={revision.edited_by} />
                    </Link>
                  ) : (
                    <Avatar person={revision.edited_by} />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 mb-1">
                      {revision.edited_by ? (
                        <Link
                          href={`/users/${revision.edited_by.id}`}
                          className="font-body-md text-body-md font-bold text-on-surface hover:text-primary hover:underline transition-colors"
                        >
                          {formatPersonName(revision.edited_by)}
                        </Link>
                      ) : (
                        <span className="font-body-md text-body-md font-bold text-on-surface">{t("systemAuthor")}</span>
                      )}
                      <span className="font-mono-sm text-mono-sm text-on-surface-variant shrink-0">
                        {formatDateTime(revision.created_at)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-body-md text-body-md text-on-surface-variant min-w-0">
                        {revision.title}
                        {index === 0 && (
                          <span className="ms-2 px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label-caps text-label-caps uppercase">
                            {tRevisions("current")}
                          </span>
                        )}
                      </p>
                      <Button variant="ghost" size="sm" onClick={() => setCompareIndex(index)}>
                        <Icon name="update" size={16} />
                        {tRevisions("compareButton")}
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {revisions && (
          <RevisionCompareModal
            article={article}
            revisions={revisions}
            index={compareIndex}
            onClose={() => setCompareIndex(null)}
            canRestore={canRestore}
            onRestored={handleRevisionRestored}
          />
        )}

        <ConfirmModal
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title={t("deleteConfirmTitle")}
          description={t("deleteConfirmBody")}
          confirmLabel={t("deleteButton")}
          danger
          onConfirm={handleDelete}
        />

        <ConfirmModal
          open={archiveOpen}
          onOpenChange={setArchiveOpen}
          title={t("archiveConfirmTitle")}
          description={t("archiveConfirmBody")}
          confirmLabel={t("archiveButton")}
          onConfirm={handleArchive}
        />

        <Modal
          open={rejectOpen}
          onOpenChange={setRejectOpen}
          title={t("rejectModalTitle")}
          isDirty={rejectReason.length > 0}
          footer={
            <Button variant="danger" onClick={handleReject}>
              {t("rejectButton")}
            </Button>
          }
        >
          <div className="space-y-2">
            <label className="block font-label-caps text-label-caps text-on-surface-variant uppercase">
              {t("rejectReasonLabel")}
            </label>
            <textarea
              className="block w-full min-h-[100px] px-4 py-2 font-body-md text-body-md text-on-surface bg-surface-container border border-outline-variant rounded-lg focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-colors"
              placeholder={t("rejectReasonPlaceholder")}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </div>
        </Modal>
      </div>

      <RelatedContent
        type="article"
        id={article.id}
        canEdit={canEdit}
        collapsed={relatedCollapsed}
        onCollapsedChange={changeRelatedCollapsed}
      />
    </div>
  );
}
