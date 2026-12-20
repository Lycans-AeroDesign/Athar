"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { Combobox } from "@/components/ui/Combobox";
import { INPUT_CLASS } from "@/components/ui/inputStyles";
import { MarkdownEditor } from "@/components/ui/MarkdownEditor";
import { Modal } from "@/components/ui/Modal";
import { createCollection, updateCollection } from "@/lib/api/collections";
import type { CollectionDetail, CollectionScope } from "@/lib/api/types";
import { errorMessage } from "@/lib/errors";
import { COLLECTION_SCOPE_ICONS } from "@/lib/optionIcons";
import { toast } from "@/lib/toast";

const SCOPES: CollectionScope[] = ["SOP", "ARTICLE", "MIXED"];

interface CollectionFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Given, the modal edits this collection; omitted, it creates one. */
  collection?: CollectionDetail;
  /** Create mode's preselected scope: the page's own focus (the article side
   * proposes ARTICLE, the SOP side SOP). The user can still pick another,
   * including MIXED. Ignored when editing. */
  defaultScope?: "SOP" | "ARTICLE";
  onSaved: (collection: CollectionDetail) => void;
}

/** Creation and edit UI for Collections/Series. Creation is reachable from
 * the editors' collection picker and the list-page shelves, editing from the
 * collection page (all gate on collection.manage, matching the backend).
 *
 * Form state seeds from the props on mount: edit callers mount it only while
 * open, so each open starts from the collection's current values. */
export function CollectionFormModal({
  open,
  onOpenChange,
  collection,
  defaultScope = "ARTICLE",
  onSaved,
}: CollectionFormModalProps) {
  const t = useTranslations("knowledge.collections");
  const commonT = useTranslations("common");
  const isEdit = collection !== undefined;
  const initial = {
    title: collection?.title ?? "",
    description: collection?.description ?? "",
    mode: collection?.mode ?? ("SERIES" as const),
    scope: collection?.content_scope ?? defaultScope,
  };
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [mode, setMode] = useState<"SERIES" | "FOLDER">(initial.mode);
  const [scope, setScope] = useState<CollectionScope>(initial.scope);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDirty =
    title.trim() !== initial.title.trim() ||
    description.trim() !== initial.description.trim() ||
    mode !== initial.mode ||
    scope !== initial.scope;

  function reset() {
    setTitle(initial.title);
    setDescription(initial.description);
    setMode(initial.mode);
    setScope(initial.scope);
    setError(null);
  }

  async function handleSave() {
    if (!title.trim()) return;
    setIsSaving(true);
    setError(null);
    try {
      const payload = { title: title.trim(), description: description.trim(), mode, content_scope: scope };
      const saved = isEdit ? await updateCollection(collection.id, payload) : await createCollection(payload);
      onSaved(saved);
      toast({ message: commonT("saved") });
      if (!isEdit) reset();
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? t("edit.title") : t("create.title")}
      isDirty={isDirty}
      footer={
        <Button onClick={handleSave} loading={isSaving} disabled={!title.trim() || (isEdit && !isDirty)}>
          {isEdit ? t("edit.saveButton") : t("create.createButton")}
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <label className="block font-label-caps text-label-caps text-on-surface-variant">
            {t("create.nameLabel")}
          </label>
          <input
            className={INPUT_CLASS}
            placeholder={t("create.namePlaceholder")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleSave();
            }}
          />
        </div>
        <div className="space-y-1">
          <span className="block font-label-caps text-label-caps text-on-surface-variant">
            {t("create.descriptionLabel")}
          </span>
          <MarkdownEditor
            value={description}
            onChange={setDescription}
            placeholder={t("create.descriptionPlaceholder")}
          />
        </div>
        <div className="space-y-1">
          <span className="block font-label-caps text-label-caps text-on-surface-variant">{t("create.typeLabel")}</span>
          <div className="flex gap-2">
            {(["SERIES", "FOLDER"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setMode(option)}
                aria-pressed={mode === option}
                className={`flex-1 border rounded-lg px-3 py-2 font-body-md text-body-md transition-colors ${
                  mode === option
                    ? "bg-primary-container text-on-primary-container border-primary"
                    : "bg-surface-container text-on-surface-variant border-outline-variant hover:border-primary"
                }`}
              >
                {option === "SERIES" ? t("mode.SERIES") : t("mode.FOLDER")}
                <span className="block font-label-md text-label-md opacity-80">
                  {option === "SERIES" ? t("create.seriesDescription") : t("create.folderDescription")}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <Combobox
            label={t("scope.label")}
            options={SCOPES.map((value) => ({
              value,
              label: t(`scope.${value}`),
              ...COLLECTION_SCOPE_ICONS[value],
            }))}
            value={scope}
            onChange={(value) => setScope(value as CollectionScope)}
          />
          <p className="font-label-md text-label-md text-on-surface-variant">{t(`scope.${scope}Hint`)}</p>
        </div>
        {error && (
          <p className="font-body-md text-body-md text-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
