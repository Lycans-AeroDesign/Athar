"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { RelationPickerModal, RelationTypeModal } from "@/components/knowledge/RelationPicker";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { Tooltip } from "@/components/ui/Tooltip";
import { Link } from "@/i18n/navigation";
import { createRelation, deleteRelation, getRelations, updateRelation } from "@/lib/api/knowledge";
import type { KnowledgeRelation, RelatableType, SearchResult } from "@/lib/api/types";
import { errorMessage } from "@/lib/errors";
import {
  formatRelationName,
  RELATABLE_ICON as ICON_BY_TYPE,
  RELATABLE_ROUTE_PREFIX as ROUTE_PREFIX,
} from "@/lib/knowledgeTypes";
import { RELATED_COLLAPSED_KEY, usePersistentFlag } from "@/lib/usePersistentFlag";

interface RelatedContentProps {
  type: RelatableType;
  id: string;
  /** Whether the viewer may add/remove relations here (same edit rights as the owning item itself). */
  canEdit: boolean;
  /**
   * Collapsed state, for a page whose body width depends on it (articles,
   * SOPs). Leave both out and the panel keeps its own remembered state.
   */
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
}

// Fixed display order for the grouped-by-type sections below (docs/VISION.md
// #26's example: "Projects / Components / Tests / Failures / Articles /
// SOPs / Documents" as labeled sub-sections rather than one flat chip row) -
// same order CONTENT_TYPES uses everywhere else (search page, GlobalSearch).
export const GROUP_ORDER: RelatableType[] = [
  "article",
  "question",
  "project",
  "component",
  "failure",
  "sop",
  "test",
  "document",
];

export const GROUP_LABEL_KEYS: Record<RelatableType, string> = {
  article: "groupArticles",
  question: "groupQuestions",
  project: "groupProjects",
  component: "groupComponents",
  failure: "groupFailures",
  sop: "groupSops",
  test: "groupTests",
  document: "groupDocuments",
};

// A light cross-link between Knowledge content (Article/Question/Project/Component/Failure/Sop/
// Test/Document), rendered as a sticky sidebar panel grouped by type with a colored accent bar.
// Adding goes through RelationPickerModal (search, then a relationship type when the pair has
// any); each link's type can be changed or removed, with actions always visible (not hover-only)
// so they work on touch screens.
export function RelatedContent({
  type,
  id,
  canEdit,
  collapsed: collapsedProp,
  onCollapsedChange,
}: RelatedContentProps) {
  const t = useTranslations("knowledge.relations");
  const [ownCollapsed, setOwnCollapsed] = usePersistentFlag(RELATED_COLLAPSED_KEY);
  const collapsed = collapsedProp ?? ownCollapsed;
  const setCollapsed = onCollapsedChange ?? setOwnCollapsed;
  const [relations, setRelations] = useState<KnowledgeRelation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editing, setEditing] = useState<KnowledgeRelation | null>(null);
  const [removing, setRemoving] = useState<KnowledgeRelation | null>(null);

  useEffect(() => {
    getRelations(type, id)
      .then(setRelations)
      .catch((err) => setError(errorMessage(err)));
  }, [type, id]);

  async function handleAdd(result: SearchResult, relationType?: string) {
    setError(null);
    try {
      const relation = await createRelation({
        source_type: type,
        source_id: id,
        target_type: result.type,
        target_id: result.id,
        relation_type: relationType,
      });
      setRelations((prev) => [...(prev ?? []).filter((r) => r.id !== relation.id), relation]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function handleChangeType(relation: KnowledgeRelation, relationType: string) {
    setError(null);
    try {
      const updated = await updateRelation(relation.id, { from_type: type, from_id: id, relation_type: relationType });
      setRelations((prev) => (prev ?? []).map((r) => (r.id === updated.id ? updated : r)));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function handleRemove(relationId: string) {
    setError(null);
    try {
      await deleteRelation(relationId);
      setRelations((prev) => (prev ?? []).filter((relation) => relation.id !== relationId));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!relations) return null;
  if (relations.length === 0 && !canEdit) return null;

  const groupedRelations = GROUP_ORDER.map((groupType) => ({
    type: groupType,
    relations: relations.filter((relation) => relation.other_type === groupType),
  })).filter((group) => group.relations.length > 0);

  if (collapsed) {
    // Desktop: a narrow rail with the count. Mobile (panel sits under the
    // body, full width): a one-line bar that expands in place.
    return (
      <aside className="w-full lg:w-auto shrink-0 lg:sticky lg:top-6 self-start animate-panel-in-end">
        <Tooltip content={t("expandPanel")}>
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-expanded={false}
            aria-label={t("expandPanel")}
            className="flex w-full lg:w-auto lg:flex-col items-center gap-2 p-3 bg-surface-container-lowest border border-outline-variant rounded-xl text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors"
          >
            <Icon name="hub" size={18} />
            <span className="lg:hidden font-label-caps text-label-caps tracking-wide flex-1 text-start">
              {t("title")}
            </span>
            {relations.length > 0 && (
              <span className="min-w-5 px-1.5 rounded-full bg-primary-container text-on-primary-container font-label-caps text-label-caps text-center">
                {relations.length}
              </span>
            )}
          </button>
        </Tooltip>
      </aside>
    );
  }

  return (
    <aside className="w-full lg:w-80 shrink-0 animate-panel-in-end bg-surface-container-lowest border border-outline-variant rounded-xl lg:sticky lg:top-6 self-start">
      <div className="flex items-center justify-between gap-2 p-4 border-b border-outline-variant bg-surface-container-high rounded-t-xl">
        <h3 className="font-label-caps text-label-caps text-on-surface tracking-wide flex items-center gap-2">
          <Icon name="hub" size={16} />
          {t("title")}
        </h3>
        <div className="flex items-center gap-1">
          {canEdit && (
            <IconButton
              icon="add"
              size={18}
              className="p-1"
              aria-label={t("addButton")}
              onClick={() => setPickerOpen(true)}
            />
          )}
          <IconButton
            icon="right_panel_close"
            size={18}
            className="p-1"
            aria-label={t("collapsePanel")}
            aria-expanded
            onClick={() => setCollapsed(true)}
          />
        </div>
      </div>

      <div className="flex flex-col p-4 gap-5">
        {relations.length === 0 ? (
          <p className="font-body-md text-body-md text-on-surface-variant">{t("emptyState")}</p>
        ) : (
          groupedRelations.map((group) => (
            <div key={group.type}>
              <h4 className="font-label-caps text-label-caps text-on-surface-variant mb-2 flex items-center gap-2">
                <span className="w-1 h-3 bg-primary rounded-full shrink-0" />
                {t(GROUP_LABEL_KEYS[group.type])}
              </h4>
              <ul className="flex flex-col gap-0.5">
                {group.relations.map((relation) => (
                  <li key={relation.id} className="group flex items-start gap-1">
                    <Link
                      href={`${ROUTE_PREFIX[relation.other_type]}/${relation.other_id}`}
                      className="flex min-w-0 flex-1 items-start gap-2 p-2 rounded-lg hover:bg-surface-variant transition-colors"
                    >
                      <Icon
                        name={ICON_BY_TYPE[relation.other_type]}
                        size={16}
                        className="text-on-surface-variant shrink-0 mt-0.5"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-body-md text-body-md text-on-surface truncate group-hover:text-primary transition-colors">
                          {relation.other_title}
                        </span>
                        {/* Only called out when it's more specific than the
                            generic fallback - keeps the common case (plain
                            "Related") from looking noisier than it needs to. */}
                        {relation.relation_label !== "RELATED" && (
                          <span className="block font-label-caps text-label-caps text-on-surface-variant">
                            {formatRelationName(relation.relation_label)}
                          </span>
                        )}
                      </span>
                    </Link>
                    {canEdit && (
                      <div className="flex shrink-0 items-center pt-1.5 lg:opacity-60 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity">
                        <Tooltip content={t("changeTypeButton")}>
                          <button
                            type="button"
                            onClick={() => setEditing(relation)}
                            aria-label={t("changeTypeButton")}
                            className="p-1 rounded text-on-surface-variant hover:text-primary transition-colors"
                          >
                            <Icon name="edit" size={14} />
                          </button>
                        </Tooltip>
                        <Tooltip content={t("removeButton")}>
                          <button
                            type="button"
                            onClick={() => setRemoving(relation)}
                            aria-label={t("removeButton")}
                            className="p-1 rounded text-on-surface-variant hover:text-error transition-colors"
                          >
                            <Icon name="delete" size={14} />
                          </button>
                        </Tooltip>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}

        {error && (
          <p className="font-body-md text-body-md text-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <RelationPickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        sourceType={type}
        sourceId={id}
        excludeKeys={new Set(relations.map((r) => `${r.other_type}:${r.other_id}`))}
        onPick={handleAdd}
      />

      {editing && (
        <RelationTypeModal
          open
          onOpenChange={(open) => !open && setEditing(null)}
          sourceType={type}
          otherType={editing.other_type}
          otherTitle={editing.other_title ?? ""}
          current={editing.relation_label}
          onPick={(relationType) => handleChangeType(editing, relationType)}
        />
      )}

      <ConfirmModal
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("removeConfirmTitle")}
        description={t("removeConfirmDescription", { title: removing?.other_title ?? "" })}
        confirmLabel={t("removeButton")}
        danger
        onConfirm={async () => {
          if (removing) await handleRemove(removing.id);
          setRemoving(null);
        }}
      />
    </aside>
  );
}
