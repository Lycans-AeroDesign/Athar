"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";

import { TEST_PASS_FAIL_CLASSES, TEST_STATUS_CLASSES } from "@/components/engineering/statusClasses";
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
import { deleteTest, getTest } from "@/lib/api/engineering";
import { useHasPermission } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";
import { formatCalendarDate } from "@/lib/format";
import { useMoveToTrash } from "@/lib/useMoveToTrash";
import { useRecordRecent } from "@/lib/useRecentItems";
import { useResource } from "@/lib/useResource";

export default function TestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("engineering.test");
  const typeT = useTranslations("engineering.testType");
  const statusT = useTranslations("engineering.testStatus");
  const passFailT = useTranslations("engineering.testPassFail");
  const canUpdate = useHasPermission("test.update");
  const canDelete = useHasPermission("test.delete");

  const { data: test, notFound } = useResource(id, getTest);
  useRecordRecent("test", id, test?.title);
  const moveToTrash = useMoveToTrash();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (notFound) {
    return <DetailMessage error>{t("notFound")}</DetailMessage>;
  }
  if (!test) {
    return <DetailPageSkeleton body="sections" />;
  }

  async function handleDelete() {
    setActionError(null);
    try {
      await moveToTrash({
        item: { type: "test", id: test!.id, title: test!.title },
        remove: () => deleteTest(test!.id),
        returnTo: "/tests",
      });
    } catch (err) {
      setActionError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col lg:flex-row gap-8 items-start">
      <div className="flex-1 w-full min-w-0 max-w-[800px] nav-min:max-w-none space-y-6">
        <BackLink href="/tests">{t("backToList")}</BackLink>

        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full font-label-caps text-label-caps border border-outline-variant text-on-surface-variant">
                {typeT(test.test_type)}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full font-label-caps text-label-caps ${TEST_STATUS_CLASSES[test.status]}`}
              >
                {statusT(test.status)}
              </span>
              {test.pass_fail && (
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full font-label-caps text-label-caps ${TEST_PASS_FAIL_CLASSES[test.pass_fail]}`}
                >
                  {passFailT(test.pass_fail)}
                </span>
              )}
            </div>
            <DetailActions
              key={test.id}
              bookmark={{ type: "test", objectId: test.id, bookmarkId: test.bookmark_id }}

              edit={canUpdate ? { label: t("editButton"), href: `/tests/${test.id}/edit` } : undefined}
              menuItems={[
                ...(canDelete
                  ? [{ label: t("deleteButton"), icon: "delete", danger: true, onSelect: () => setDeleteOpen(true) }]
                  : []),
              ]}
            />
          </div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-display text-on-surface">{test.title}</h1>
            {test.visibility === "RESTRICTED" && (
              <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label-caps text-label-caps">
                <Icon name="lock" size={12} />
                {t("visibilityRESTRICTED")}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-sm text-mono-sm text-on-surface-variant">
            {test.date && <span>{formatCalendarDate(test.date)}</span>}
            {test.project && (
              <span>
                {t("projectLabel")}: {test.project.name}
              </span>
            )}
            {test.location && <span>{test.location}</span>}
            <UpdatedBadge updatedAt={test.updated_at} createdAt={test.created_at} />
          </div>
          <ContributorsRow contributors={test.contributors} />
        </div>

        {actionError && (
          <p className="font-body-md text-body-md text-error" role="alert">
            {actionError}
          </p>
        )}

        {test.objective && (
          <section>
            <h2 className="font-headline-md text-headline-md text-on-surface mb-2 border-b border-outline-variant pb-1">
              {t("objectiveLabel")}
            </h2>
            <Markdown content={test.objective} />
          </section>
        )}
        {test.configuration && (
          <section>
            <h2 className="font-headline-md text-headline-md text-on-surface mb-2 border-b border-outline-variant pb-1">
              {t("configurationLabel")}
            </h2>
            <Markdown content={test.configuration} />
          </section>
        )}
        {test.procedure && (
          <section>
            <h2 className="font-headline-md text-headline-md text-on-surface mb-2 border-b border-outline-variant pb-1">
              {t("procedureLabel")}
            </h2>
            <Markdown content={test.procedure} />
          </section>
        )}
        {test.results && (
          <section>
            <h2 className="font-headline-md text-headline-md text-on-surface mb-2 border-b border-outline-variant pb-1">
              {t("resultsLabel")}
            </h2>
            <Markdown content={test.results} />
          </section>
        )}
        {test.conclusion && (
          <section>
            <h2 className="font-headline-md text-headline-md text-on-surface mb-2 border-b border-outline-variant pb-1">
              {t("conclusionLabel")}
            </h2>
            <Markdown content={test.conclusion} />
          </section>
        )}

        <Attachments type="test" id={test.id} canEdit={canUpdate} />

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

      <RelatedContent type="test" id={test.id} canEdit={canUpdate} />
    </div>
  );
}
