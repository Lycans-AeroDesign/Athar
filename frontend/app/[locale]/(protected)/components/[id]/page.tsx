"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";

import { EngineeringStatusPill, StockStatusPill } from "@/components/engineering/ComponentBadges";
import { Attachments } from "@/components/knowledge/Attachments";
import { ContributorsRow } from "@/components/knowledge/Contributors";
import { RelatedContent } from "@/components/knowledge/RelatedContent";
import { AuthenticatedImage } from "@/components/ui/AuthenticatedImage";
import { BackLink } from "@/components/ui/BackLink";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { DetailActions } from "@/components/ui/DetailActions";
import { DetailMessage } from "@/components/ui/DetailMessage";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/ui/Markdown";
import { DetailPageSkeleton } from "@/components/ui/Skeleton";
import { TagChip } from "@/components/ui/TagChip";
import { UpdatedBadge } from "@/components/ui/UpdatedBadge";
import { Link } from "@/i18n/navigation";
import { deleteComponent, getComponent } from "@/lib/api/engineering";
import { useHasPermission } from "@/lib/auth/permissions";
import { formatDate } from "@/lib/datetime";
import { errorMessage } from "@/lib/errors";
import { formatPersonName } from "@/lib/format";
import { CONDITION_ICONS, INVENTORY_TYPE_ICONS } from "@/lib/optionIcons";
import { useMoveToTrash } from "@/lib/useMoveToTrash";
import { useRecordRecent } from "@/lib/useRecentItems";
import { useResource } from "@/lib/useResource";

export default function ComponentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("engineering.component");
  const conditionT = useTranslations("engineering.componentCondition");
  const inventoryTypeT = useTranslations("engineering.inventoryType");
  const canUpdate = useHasPermission("component.update");
  const canDelete = useHasPermission("component.delete");

  const { data: component, notFound } = useResource(id, getComponent);
  useRecordRecent("component", id, component?.name);
  const moveToTrash = useMoveToTrash();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (notFound) {
    return <DetailMessage error>{t("notFound")}</DetailMessage>;
  }
  if (!component) {
    return <DetailPageSkeleton headerPills={2} />;
  }

  async function handleDelete() {
    setActionError(null);
    try {
      await moveToTrash({
        item: { type: "component", id: component!.id, title: component!.name },
        remove: () => deleteComponent(component!.id),
        returnTo: "/components",
      });
    } catch (err) {
      setActionError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col lg:flex-row gap-8 items-start">
      <div className="flex-1 w-full min-w-0 max-w-[800px] nav-min:max-w-none space-y-6">
        <BackLink href="/components">{t("backToList")}</BackLink>

        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {component.category && (
                <span className="font-label-caps text-label-caps text-primary">{component.category.name}</span>
              )}
              <EngineeringStatusPill status={component.status} />
              <StockStatusPill status={component.stock_status} />
            </div>
            <DetailActions
              key={component.id}
              bookmark={{ type: "component", objectId: component.id, bookmarkId: component.bookmark_id }}

              edit={canUpdate ? { label: t("editButton"), href: `/components/${component.id}/edit` } : undefined}
              menuItems={[
                ...(canDelete
                  ? [{ label: t("deleteButton"), icon: "delete", danger: true, onSelect: () => setDeleteOpen(true) }]
                  : []),
              ]}
            />
          </div>
          <div className="flex items-start gap-4">
            {component.photo && (
              <div className="h-20 w-20 rounded-lg border border-outline-variant overflow-hidden shrink-0">
                <AuthenticatedImage
                  src={component.photo.download_url}
                  size="sm"
                  alt={component.name}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-3">
                <h1 className="font-display text-display text-on-surface">{component.name}</h1>
                {component.visibility === "RESTRICTED" && (
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label-caps text-label-caps">
                    <Icon name="lock" size={12} />
                    {t("visibilityRESTRICTED")}
                  </span>
                )}
              </div>
              {(component.manufacturer || component.part_number) && (
                <p className="font-body-md text-body-md text-on-surface-variant">
                  {[component.manufacturer, component.part_number].filter(Boolean).join(" · ")}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`font-mono-sm text-mono-sm ${
                    component.quantity_available > 0 ? "text-on-surface-variant" : "text-error"
                  }`}
                >
                  {t("quantityInStock", { count: component.quantity_available })}
                  {component.unit && ` · ${component.unit}`}
                </span>
                {component.location && (
                  <Link
                    href={`/components?location=${component.location.id}`}
                    className="flex items-center gap-1 font-body-md text-body-md text-on-surface-variant hover:text-primary"
                  >
                    <Icon name="place" size={14} />
                    {component.location.name}
                  </Link>
                )}
                {component.link && (
                  <a
                    href={component.link}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 font-label-caps text-label-caps text-primary hover:underline"
                  >
                    <Icon name="link" size={14} />
                    {t("viewLinkButton")}
                  </a>
                )}
                <UpdatedBadge updatedAt={component.updated_at} createdAt={component.created_at} />
              </div>
            </div>
          </div>
          {component.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {component.tags.map((tag) => (
                <TagChip key={tag.id} tag={tag} />
              ))}
            </div>
          )}
          <ContributorsRow contributors={component.contributors} />
        </div>

        {actionError && (
          <p className="font-body-md text-body-md text-error" role="alert">
            {actionError}
          </p>
        )}

        {component.stock_status && (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
            <div className="bg-surface-container-low px-4 py-2 border-b border-outline-variant flex items-center gap-2">
              <Icon name="inventory" size={16} className="text-on-surface-variant" />
              <span className="font-label-caps text-label-caps text-on-surface">{t("inventoryTitle")}</span>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 p-4">
              <InventoryFact label={t("inventoryTypeLabel")}>
                {component.inventory_type ? (
                  <span className="inline-flex items-center gap-1">
                    <Icon name={INVENTORY_TYPE_ICONS[component.inventory_type].icon} size={14} />
                    {inventoryTypeT(component.inventory_type)}
                  </span>
                ) : (
                  t("noValue")
                )}
              </InventoryFact>
              <InventoryFact label={t("locationLabel")}>{component.location?.name ?? t("noValue")}</InventoryFact>
              <InventoryFact label={t("quantityAvailableLabel")}>
                {[component.quantity_available, component.unit].filter((part) => part !== "").join(" ")}
              </InventoryFact>
              <InventoryFact label={t("minQuantityLabel")}>{component.min_quantity ?? t("noValue")}</InventoryFact>
              <InventoryFact label={t("conditionLabel")}>
                {component.condition ? (
                  <span className="inline-flex items-center gap-1">
                    <Icon
                      name={CONDITION_ICONS[component.condition].icon}
                      size={14}
                      className={CONDITION_ICONS[component.condition].iconClassName}
                    />
                    {conditionT(component.condition)}
                  </span>
                ) : (
                  t("noValue")
                )}
              </InventoryFact>
              <InventoryFact label={t("stockStatusLabel")}>
                <StockStatusPill status={component.stock_status} />
              </InventoryFact>
              <InventoryFact label={t("lastUpdatedLabel")}>
                {component.updated_by
                  ? t("lastUpdatedBy", {
                      date: formatDate(component.updated_at),
                      name: formatPersonName(component.updated_by) ?? "",
                    })
                  : formatDate(component.updated_at)}
              </InventoryFact>
              {component.inventory_notes && (
                <InventoryFact label={t("inventoryNotesLabel")} wide>
                  <span className="whitespace-pre-line">{component.inventory_notes}</span>
                </InventoryFact>
              )}
            </dl>
          </div>
        )}

        {component.summary ? (
          <Markdown content={component.summary} />
        ) : (
          <p className="font-body-md text-body-md text-on-surface-variant">{t("noSummary")}</p>
        )}

        {component.specifications.length > 0 && (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
            <div className="bg-surface-container-low px-4 py-2 border-b border-outline-variant">
              <span className="font-label-caps text-label-caps text-on-surface">{t("specificationsTitle")}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <tbody>
                  {component.specifications.map((row, i) => (
                    <tr key={i} className="border-b border-outline-variant last:border-b-0">
                      <th className="px-4 py-2 font-body-md text-body-md text-on-surface-variant font-normal text-start w-1/3">
                        {row.label}
                      </th>
                      <td className="px-4 py-2 wrap-anywhere font-mono-sm text-mono-sm text-on-surface">{row.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <Attachments type="component" id={component.id} canEdit={canUpdate} />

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

      <RelatedContent type="component" id={component.id} canEdit={canUpdate} />
    </div>
  );
}

function InventoryFact({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="font-label-caps text-label-caps text-on-surface-variant">{label}</dt>
      <dd className="mt-1 font-body-md text-body-md text-on-surface">{children}</dd>
    </div>
  );
}
