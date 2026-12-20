"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";

import { FAILURE_SEVERITY_CLASSES, FAILURE_STATUS_CLASSES } from "@/components/engineering/statusClasses";
import { Attachments } from "@/components/knowledge/Attachments";
import { ContributorsRow } from "@/components/knowledge/Contributors";
import { RelatedContent } from "@/components/knowledge/RelatedContent";
import { BackLink } from "@/components/ui/BackLink";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { DetailActions } from "@/components/ui/DetailActions";
import { DetailMessage } from "@/components/ui/DetailMessage";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/ui/Markdown";
import { DetailPageSkeleton } from "@/components/ui/Skeleton";
import { UpdatedBadge } from "@/components/ui/UpdatedBadge";
import { deleteFailure, getFailure } from "@/lib/api/engineering";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useHasPermission } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";
import { formatCalendarDate } from "@/lib/format";
import { useMoveToTrash } from "@/lib/useMoveToTrash";
import { useRecordRecent } from "@/lib/useRecentItems";
import { useResource } from "@/lib/useResource";

export default function FailureDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("engineering.failure");
  const severityT = useTranslations("engineering.failureSeverity");
  const statusT = useTranslations("engineering.failureStatus");
  const { user } = useAuth();
  const canUpdate = useHasPermission("failure.update");
  const canDelete = useHasPermission("failure.delete");

  const { data: failure, notFound } = useResource(id, getFailure);
  useRecordRecent("failure", id, failure?.title);
  const moveToTrash = useMoveToTrash();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (notFound) {
    return <DetailMessage error>{t("notFound")}</DetailMessage>;
  }
  if (!failure) {
    return <DetailPageSkeleton body="sections" />;
  }

  async function handleDelete() {
    setActionError(null);
    try {
      await moveToTrash({
        item: { type: "failure", id: failure!.id, title: failure!.title },
        remove: () => deleteFailure(failure!.id),
        returnTo: "/failures",
      });
    } catch (err) {
      setActionError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col lg:flex-row gap-8 items-start">
      <div className="flex-1 w-full min-w-0 max-w-[800px] nav-min:max-w-none space-y-6">
        <BackLink href="/failures">{t("backToList")}</BackLink>

        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full font-label-caps text-label-caps ${FAILURE_SEVERITY_CLASSES[failure.severity]}`}
              >
                {severityT(failure.severity)}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full font-label-caps text-label-caps ${FAILURE_STATUS_CLASSES[failure.status]}`}
              >
                {statusT(failure.status)}
              </span>
            </div>
            <DetailActions
              key={failure.id}
              bookmark={{ type: "failure", objectId: failure.id, bookmarkId: failure.bookmark_id }}

              edit={canUpdate ? { label: t("editButton"), href: `/failures/${failure.id}/edit` } : undefined}
              menuItems={[
                ...(canDelete
                  ? [{ label: t("deleteButton"), icon: "delete", danger: true, onSelect: () => setDeleteOpen(true) }]
                  : []),
              ]}
            />
          </div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-display text-on-surface">{failure.title}</h1>
            {failure.visibility === "RESTRICTED" && (
              <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label-caps text-label-caps">
                <Icon name="lock" size={12} />
                {t("visibilityRESTRICTED")}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-sm text-mono-sm text-on-surface-variant">
            {failure.date && <span>{formatCalendarDate(failure.date)}</span>}
            {failure.component && (
              <span>
                {t("colComponent")}: {failure.component.name}
              </span>
            )}
            {failure.project && (
              <span>
                {t("projectLabel")}: {failure.project.name}
              </span>
            )}
            {failure.aircraft && <span>{failure.aircraft}</span>}
            <UpdatedBadge updatedAt={failure.updated_at} createdAt={failure.created_at} />
          </div>
          <ContributorsRow contributors={failure.contributors} />
        </div>

        {actionError && (
          <p className="font-body-md text-body-md text-error" role="alert">
            {actionError}
          </p>
        )}

        {failure.summary && (
          <section>
            <h2 className="font-headline-md text-headline-md text-on-surface mb-2 border-b border-outline-variant pb-1">
              {t("summaryLabel")}
            </h2>
            <Markdown content={failure.summary} />
          </section>
        )}
        {failure.root_cause && (
          <section>
            <h2 className="font-headline-md text-headline-md text-on-surface mb-2 border-b border-outline-variant pb-1">
              {t("rootCauseLabel")}
            </h2>
            <Markdown content={failure.root_cause} />
          </section>
        )}
        {failure.corrective_action && (
          <section>
            <h2 className="font-headline-md text-headline-md text-on-surface mb-2 border-b border-outline-variant pb-1">
              {t("correctiveActionLabel")}
            </h2>
            <Markdown content={failure.corrective_action} />
          </section>
        )}
        {failure.preventive_action && (
          <section>
            <h2 className="font-headline-md text-headline-md text-on-surface mb-2 border-b border-outline-variant pb-1">
              {t("preventiveActionLabel")}
            </h2>
            <Markdown content={failure.preventive_action} />
          </section>
        )}

        <Attachments
          type="failure"
          id={failure.id}
          canEdit={canUpdate}
          // Reporters can keep adding photos of their own report without failure.update.
          canAdd={canUpdate || user?.id === failure.created_by?.id}
        />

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

      <RelatedContent type="failure" id={failure.id} canEdit={canUpdate} />
    </div>
  );
}
