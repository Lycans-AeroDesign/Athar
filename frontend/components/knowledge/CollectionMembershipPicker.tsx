"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { CollectionFormModal } from "@/components/knowledge/CollectionFormModal";
import { Icon } from "@/components/ui/Icon";
import { getCollection, getCollectionsIncludingMixed } from "@/lib/api/collections";
import type { CollectionSummary } from "@/lib/api/types";
import { errorMessage } from "@/lib/errors";

/** Editor widget listing the SOP-adjacent (or article-adjacent) collections
 * with toggle-in/toggle-out checkboxes, plus an inline create option (see
 * CollectionFormModal): someone organizing a series can mint it right
 * there instead of hunting for where collections live. The whole widget is
 * only rendered for collection.manage holders - adding content to a
 * collection is a manage action backend-side, so showing it to anyone else
 * would just save 403s.
 *
 * The save handler turns the selection into a diff against the item's
 * original memberships (collections.ts syncCollectionMembership).
 *
 * The list is the page's scope plus MIXED, and also any collection the item
 * already belongs to under another scope (e.g. an article in an SOP-scoped
 * series), so an existing membership never becomes invisible and
 * un-removable here. */
export function CollectionMembershipPicker({
  itemType,
  selectedIds,
  onChange,
}: {
  itemType: string;
  selectedIds: string[];
  onChange: (selectedIds: string[]) => void;
}) {
  const t = useTranslations("knowledge.collections");
  const [collections, setCollections] = useState<CollectionSummary[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The memberships the item had when the editor opened - later picks always
  // come from the loaded list (or the create modal), so only these can be
  // missing from it.
  const [initialIds] = useState(selectedIds);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const scoped = await getCollectionsIncludingMixed(itemType === "sop" ? "SOP" : "ARTICLE");
      const loaded = new Set(scoped.map((collection) => collection.id));
      // A collection this viewer can't read (RESTRICTED) fails to load and is
      // simply left out - the membership is kept, since the diff only
      // touches ids the user toggles.
      const extra = await Promise.all(
        initialIds.filter((id) => !loaded.has(id)).map((id) => getCollection(id).catch(() => null)),
      );
      const all: CollectionSummary[] = [...scoped, ...extra.filter((c) => c !== null)];
      if (!cancelled) setCollections(all.sort((a, b) => a.title.localeCompare(b.title)));
    })().catch((err) => {
      if (!cancelled) setLoadError(errorMessage(err));
    });
    return () => {
      cancelled = true;
    };
  }, [itemType, initialIds]);

  function toggle(collectionId: string) {
    onChange(
      selectedIds.includes(collectionId)
        ? selectedIds.filter((id) => id !== collectionId)
        : [...selectedIds, collectionId],
    );
  }

  if (loadError) {
    return <p className="font-body-md text-body-md text-error">{loadError}</p>;
  }
  if (collections.length === 0 && !loadError) {
    return (
      <>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 border border-dashed border-primary text-primary rounded-full px-3 py-1.5 font-label-md text-label-md hover:bg-primary-container transition-colors"
        >
          <Icon name="add" size={14} />
          {t("picker.createNew")}
        </button>
        <p className="font-label-md text-label-md text-on-surface-variant">{t("picker.browseNote")}</p>
        <CollectionFormModal
          open={createOpen}
          onOpenChange={setCreateOpen}
          defaultScope={itemType === "sop" ? "SOP" : "ARTICLE"}
          onSaved={(collection) => {
            setCollections((existing) => [...existing, collection].sort((a, b) => a.title.localeCompare(b.title)));
            onChange([...selectedIds, collection.id]);
          }}
        />
      </>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {collections.map((collection) => {
        const selected = selectedIds.includes(collection.id);
        return (
          <button
            key={collection.id}
            type="button"
            onClick={() => toggle(collection.id)}
            aria-pressed={selected}
            className={`inline-flex items-center gap-1.5 border rounded-full px-3 py-1.5 font-label-md text-label-md transition-colors ${
              selected
                ? "bg-primary text-on-primary border-primary"
                : "bg-surface-container text-on-surface-variant border-outline-variant hover:border-primary hover:text-on-surface"
            }`}
          >
            <Icon
              name={selected ? "check_circle" : collection.mode === "SERIES" ? "format_list_numbered" : "folder_open"}
              size={14}
            />
            <span className="max-w-[240px] truncate">{collection.title}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => setCreateOpen(true)}
        className="inline-flex items-center gap-1.5 border border-dashed border-primary text-primary rounded-full px-3 py-1.5 font-label-md text-label-md hover:bg-primary-container transition-colors"
      >
        <Icon name="add" size={14} />
        {t("picker.createNew")}
      </button>
      <CollectionFormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultScope={itemType === "sop" ? "SOP" : "ARTICLE"}
        onSaved={(collection) => {
          setCollections((existing) => [...existing, collection].sort((a, b) => a.title.localeCompare(b.title)));
          onChange([...selectedIds, collection.id]);
        }}
      />
    </div>
  );
}
