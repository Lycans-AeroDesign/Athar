"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { INPUT_CLASS } from "@/components/ui/inputStyles";
import { LoadError } from "@/components/ui/LoadError";
import { MarkdownEditor } from "@/components/ui/MarkdownEditor";
import {
  getPolicyOverview,
  POLICY_KINDS,
  publishPolicy,
  savePolicyDraft,
  type PolicyKind,
  type PolicyOverview,
} from "@/lib/api/policies";
import { formatDateTime } from "@/lib/datetime";
import { errorMessage } from "@/lib/errors";
import { toast } from "@/lib/toast";

import { PoliciesSettingsSkeleton } from "./SettingsSkeletons";

// Rendered only with organization.manage (see settings/page.tsx). One card
// per policy kind: edit a draft (invisible to members), then publish it as a
// new version - after which every member, the publisher included, has to
// accept it before they can keep using the app (see PolicyGate).
export function PoliciesSettingsForm() {
  const t = useTranslations("settings.policies");
  const [overview, setOverview] = useState<PolicyOverview[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  function reload() {
    getPolicyOverview().then(setOverview);
  }

  useEffect(() => {
    getPolicyOverview().then(setOverview, (err) => setLoadError(errorMessage(err)));
  }, [loadAttempt]);

  function retryLoad() {
    setLoadError(null);
    setLoadAttempt((n) => n + 1);
  }

  if (!overview) {
    if (loadError) return <LoadError message={loadError} onRetry={retryLoad} />;
    return <PoliciesSettingsSkeleton />;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <p className="font-body-md text-body-md text-on-surface-variant">{t("description")}</p>
      {POLICY_KINDS.map((kind) => {
        const row = overview.find((r) => r.kind === kind);
        return row ? <PolicyCard key={`${kind}-${row.current?.version ?? 0}`} row={row} onChanged={reload} /> : null;
      })}
    </div>
  );
}

function PolicyCard({ row, onChanged }: { row: PolicyOverview; onChanged: () => void }) {
  const t = useTranslations("settings.policies");
  const commonT = useTranslations("common");
  const kind: PolicyKind = row.kind;
  const savedTitle = row.draft?.title ?? row.current?.title ?? "";
  const savedContent = row.draft?.content ?? row.current?.content ?? "";

  const [title, setTitle] = useState(savedTitle);
  const [content, setContent] = useState(savedContent);
  const [baseline, setBaseline] = useState({ title: savedTitle, content: savedContent });
  const [hasUnpublished, setHasUnpublished] = useState(row.has_unpublished_changes);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDirty = title !== baseline.title || content !== baseline.content;

  async function handleSave() {
    setIsSaving(true);
    setError(null);
    try {
      const draft = await savePolicyDraft(kind, { title, content });
      setBaseline({ title: draft.title, content: draft.content });
      setHasUnpublished(!row.current || draft.title !== row.current.title || draft.content !== row.current.content);
      toast({ message: commonT("saved") });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setIsSaving(false);
    }
  }

  async function handlePublish() {
    setError(null);
    try {
      await publishPolicy(kind);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="bg-surface rounded-xl border border-outline-variant p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface">{t(`kind${kind}`)}</h2>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            {row.current
              ? t("currentVersion", {
                  version: row.current.version,
                  date: formatDateTime(row.current.published_at),
                  accepted: row.accepted_count,
                  members: row.member_count,
                })
              : t("notPublished")}
          </p>
        </div>
        {hasUnpublished && (
          <span className="font-label-caps text-label-caps rounded-full px-2 py-0.5 bg-warning-container text-on-warning-container">
            {t("unpublishedChanges")}
          </span>
        )}
      </div>

      <input
        className={INPUT_CLASS}
        placeholder={t("titlePlaceholder")}
        aria-label={t("titlePlaceholder")}
        value={title}
        maxLength={200}
        onChange={(e) => setTitle(e.target.value)}
      />
      <MarkdownEditor value={content} onChange={setContent} placeholder={t("contentPlaceholder")} />

      {error && (
        <p className="font-body-md text-body-md text-error" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-col sm:flex-row sm:justify-end gap-3 *:w-full sm:*:w-auto">
        <Button variant="secondary" onClick={handleSave} loading={isSaving} disabled={!isDirty || !title.trim()}>
          {t("saveDraft")}
        </Button>
        <Button onClick={() => setConfirmPublishOpen(true)} disabled={isDirty || isSaving || !hasUnpublished}>
          {t("publish")}
        </Button>
      </div>
      {isDirty && (
        <p className="font-body-sm text-body-sm text-on-surface-variant text-end">{t("saveBeforePublish")}</p>
      )}

      <ConfirmModal
        open={confirmPublishOpen}
        onOpenChange={setConfirmPublishOpen}
        title={t("publishConfirmTitle")}
        description={t("publishConfirmBody")}
        confirmLabel={t("publish")}
        onConfirm={handlePublish}
      />
    </div>
  );
}
