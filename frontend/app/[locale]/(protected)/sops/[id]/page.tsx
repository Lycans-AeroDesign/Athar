"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { Attachments } from "@/components/knowledge/Attachments";
import { CoAuthorsByline } from "@/components/knowledge/CoAuthorsByline";
import { CollectionMembershipLine } from "@/components/knowledge/CollectionMembershipLine";
import { ContributorsRow } from "@/components/knowledge/Contributors";
import { RelatedContent } from "@/components/knowledge/RelatedContent";
import { SeriesStepper } from "@/components/knowledge/SeriesStepper";
import { TableOfContents } from "@/components/knowledge/TableOfContents";
import { BackLink } from "@/components/ui/BackLink";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { DetailActions } from "@/components/ui/DetailActions";
import { DetailMessage } from "@/components/ui/DetailMessage";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/ui/Markdown";
import { DetailPageSkeleton } from "@/components/ui/Skeleton";
import { TagChip } from "@/components/ui/TagChip";
import { UpdatedBadge } from "@/components/ui/UpdatedBadge";
import { deleteSop, getSop } from "@/lib/api/engineering";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useHasPermission } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";
import { extractHeadings } from "@/lib/toc";
import { useMoveToTrash } from "@/lib/useMoveToTrash";
import { RELATED_COLLAPSED_KEY, TOC_COLLAPSED_KEY, usePersistentFlag } from "@/lib/usePersistentFlag";
import { useRecordRecent } from "@/lib/useRecentItems";
import { useResource } from "@/lib/useResource";
import { useMeasuredSlide } from "@/lib/useSlideTransition";

export default function SopDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("engineering.sop");
  const canUpdate = useHasPermission("sop.update");
  const canDelete = useHasPermission("sop.delete");
  const { user } = useAuth();

  const { data: sop, notFound } = useResource(id, getSop);
  useRecordRecent("sop", id, sop?.title);
  const moveToTrash = useMoveToTrash();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const canEdit =
    canUpdate ||
    Boolean(user && sop && (user.id === sop.created_by?.id || (sop.co_authors ?? []).some((c) => c.id === user.id)));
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
  const headings = useMemo(() => (sop?.content ? extractHeadings(sop.content) : []), [sop]);

  if (notFound) {
    return <DetailMessage error>{t("notFound")}</DetailMessage>;
  }
  if (!sop) {
    return <DetailPageSkeleton />;
  }

  // A folded-away side panel hands its width to the body instead of leaving
  // a gap beside an 800px column.
  const isWide = (headings.length > 0 && tocCollapsed) || relatedCollapsed;

  async function handleDelete() {
    setActionError(null);
    try {
      await moveToTrash({
        item: { type: "sop", id: sop!.id, title: sop!.title },
        remove: () => deleteSop(sop!.id),
        returnTo: "/sops",
      });
    } catch (err) {
      setActionError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col lg:flex-row gap-8 items-start">
      <TableOfContents headings={headings} collapsed={tocCollapsed} onCollapsedChange={changeTocCollapsed} />

      <div
        ref={bodyColumn}
        className={`flex-1 w-full min-w-0 space-y-6 ${isWide ? "" : "max-w-[800px] nav-min:max-w-none"}`}
      >
        <BackLink href="/sops">{t("backToList")}</BackLink>

        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="bg-surface-variant text-on-surface-variant font-label-caps text-label-caps px-2.5 py-1 rounded-full">
                {t("badgeLabel")}
              </span>
              {sop.mandatory && (
                <span className="bg-warning-container text-on-warning-container font-label-caps text-label-caps px-2.5 py-1 rounded-full">
                  {t("mandatoryLabel")}
                </span>
              )}
            </div>
            <DetailActions
              key={sop.id}
              bookmark={{ type: "sop", objectId: sop.id, bookmarkId: sop.bookmark_id }}
              share={{
                title: sop.title,
                publicLink: {
                  type: "sop",
                  objectId: sop.id,
                  isPublished: true,
                  isRestricted: sop.visibility === "RESTRICTED",
                },
              }}
              edit={canEdit ? { label: t("editButton"), href: `/sops/${sop.id}/edit` } : undefined}
              menuItems={[
                ...(canDelete
                  ? [{ label: t("deleteButton"), icon: "delete", danger: true, onSelect: () => setDeleteOpen(true) }]
                  : []),
              ]}
            />
          </div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-display text-on-surface">{sop.title}</h1>
            {sop.visibility === "RESTRICTED" && (
              <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label-caps text-label-caps">
                <Icon name="lock" size={12} />
                {t("visibilityRESTRICTED")}
              </span>
            )}
          </div>
          {sop.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {sop.tags.map((tag) => (
                <TagChip key={tag.id} tag={tag} />
              ))}
            </div>
          )}
          <UpdatedBadge updatedAt={sop.updated_at} createdAt={sop.created_at} />
          {sop.co_authors && sop.co_authors.length > 0 && <CoAuthorsByline coAuthors={sop.co_authors} />}
          <ContributorsRow contributors={sop.contributors} />
          <CollectionMembershipLine collections={sop.collections} />
        </div>

        {actionError && (
          <p className="font-body-md text-body-md text-error" role="alert">
            {actionError}
          </p>
        )}

        {sop.safety_notes && (
          <div className="bg-error-container border-s-4 border-error rounded-e-xl p-4 flex gap-3 items-start">
            <Icon name="report_problem" size={20} className="text-on-error-container shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <h3 className="font-headline-md text-headline-md text-on-error-container mb-1">
                {t("safetyNotesLabel")}
              </h3>
              <div className="font-body-md text-body-md text-on-error-container max-w-none [&_p]:text-on-error-container [&_p]:mb-2 [&_p:last-child]:mb-0 [&_li]:text-on-error-container [&_strong]:text-on-error-container [&_strong]:font-bold [&_code]:text-on-error-container [&_code]:bg-error/20 [&_code]:px-1 [&_code]:rounded [&_a]:underline [&_a]:text-on-error-container [&_ul]:list-disc [&_ul]:ps-5 [&_ol]:list-decimal [&_ol]:ps-5">
                <Markdown content={sop.safety_notes} />
              </div>
            </div>
          </div>
        )}

        {sop.content ? (
          <Markdown content={sop.content} />
        ) : (
          <p className="font-body-md text-body-md text-on-surface-variant">{t("noContent")}</p>
        )}

        {sop.collections.map((context) => (
          <SeriesStepper key={context.id} context={context} />
        ))}

        <Attachments type="sop" id={sop.id} canEdit={canUpdate} />

        <ConfirmModal
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title={t("deleteConfirmTitle")}
          description={t("deleteConfirmBody")}
          confirmLabel={t("deleteButton")}
          danger
          onConfirm={handleDelete}
        />
      </div>

      <RelatedContent
        type="sop"
        id={sop.id}
        canEdit={canUpdate}
        collapsed={relatedCollapsed}
        onCollapsedChange={changeRelatedCollapsed}
      />
    </div>
  );
}
