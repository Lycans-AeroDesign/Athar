"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { PendingRelations, toRelationInputs, type PendingRelation } from "@/components/knowledge/PendingRelations";
import {
  EMPTY_RESTRICTED_ACCESS_DRAFT,
  RestrictedAccessPicker,
  type RestrictedAccessDraft,
} from "@/components/knowledge/RestrictedAccessPicker";
import { effectiveVisibility, VisibilitySelect } from "@/components/knowledge/VisibilitySelect";
import { Button } from "@/components/ui/Button";
import { ChangedIndicator } from "@/components/ui/ChangedIndicator";
import { Combobox } from "@/components/ui/Combobox";
import { Icon } from "@/components/ui/Icon";
import { INPUT_CLASS } from "@/components/ui/inputStyles";
import { MarkdownEditor } from "@/components/ui/MarkdownEditor";
import { PhotoDropzone } from "@/components/ui/PhotoDropzone";
import { SavingOverlay } from "@/components/ui/SavingOverlay";
import { TitleInput } from "@/components/ui/TitleInput";
import { useRouter } from "@/i18n/navigation";
import { addAccessGrant, removeAccessGrant } from "@/lib/api/accessGrants";
import {
  addFailureAttachment,
  createFailure,
  getComponents,
  getProjects,
  updateFailure,
  type FailureWritePayload,
} from "@/lib/api/engineering";
import { uploadFile } from "@/lib/api/files";
import type {
  ComponentSummary,
  FailureDetail,
  FailureSeverity,
  FailureStatus,
  ProjectSummary,
  StoredFileRef,
  Visibility,
} from "@/lib/api/types";
import { toCalendarDate } from "@/lib/datetime";
import { errorMessage } from "@/lib/errors";
import { FAILURE_SEVERITY_ICONS, FAILURE_STATUS_ICONS } from "@/lib/optionIcons";
import { toast } from "@/lib/toast";
import { useSaveOnce } from "@/lib/useSaveOnce";
import { useUnsavedChangesGuard } from "@/lib/useUnsavedChangesGuard";

const SEVERITY_VALUES: FailureSeverity[] = ["LOW", "MEDIUM", "HIGH"];
const STATUS_VALUES: FailureStatus[] = ["UNDER_INVESTIGATION", "RESOLVED"];

interface FailureEditorProps {
  /** Preselects the project on a new item (e.g. from a ?project= link). */
  initialProjectId?: string | null;
  failure?: FailureDetail;
  onDirtyChange?: (dirty: boolean) => void;
}

// A new report asks only for what the person standing next to the broken part knows: what failed,
// how bad, a photo and a few words. Everything else waits behind "Add more details", or for a
// later edit, where every field is shown.
//
// Structured like ArticleEditor.tsx - no draft/review workflow (see
// backend/knowledge/models.py's Failure docstring), so one Save action.
// Four separate markdown bodies (summary/root cause/corrective/preventive)
// instead of one - matches docs/VISION.md #16's field list and the
// athar_failure_detail mockup's actual section breakdown.
export function FailureEditor({ failure, onDirtyChange, initialProjectId = null }: FailureEditorProps) {
  const t = useTranslations("engineering.failure");
  const commonT = useTranslations("common");
  const severityT = useTranslations("engineering.failureSeverity");
  const statusT = useTranslations("engineering.failureStatus");
  const router = useRouter();

  const [components, setComponents] = useState<ComponentSummary[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [title, setTitle] = useState(failure?.title ?? "");
  const [componentId, setComponentId] = useState<string | null>(failure?.component?.id ?? null);
  const [componentName, setComponentName] = useState(failure?.component?.name ?? "");
  const [projectId, setProjectId] = useState<string | null>(failure?.project?.id ?? initialProjectId);
  const [aircraft, setAircraft] = useState(failure?.aircraft ?? "");
  const [initialDate] = useState<string | null>(() => (failure ? failure.date : toCalendarDate(new Date())));
  const [date, setDate] = useState<string | null>(initialDate);
  const [photo, setPhoto] = useState<StoredFileRef | null>(null);
  const [photoProgress, setPhotoProgress] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [detailsOpened, setDetailsOpened] = useState(false);
  const [componentQuery, setComponentQuery] = useState("");
  const [severity, setSeverity] = useState<FailureSeverity>(failure?.severity ?? "MEDIUM");
  const [status, setStatus] = useState<FailureStatus>(failure?.status ?? "UNDER_INVESTIGATION");
  const [summary, setSummary] = useState(failure?.summary ?? "");
  const [rootCause, setRootCause] = useState(failure?.root_cause ?? "");
  const [correctiveAction, setCorrectiveAction] = useState(failure?.corrective_action ?? "");
  const [preventiveAction, setPreventiveAction] = useState(failure?.preventive_action ?? "");
  // null = not explicitly chosen (new item only): inherits the project's visibility if one is picked.
  const [visibility, setVisibility] = useState<Visibility | null>(failure?.visibility ?? null);
  const [pendingRelations, setPendingRelations] = useState<PendingRelation[]>([]);
  const [restrictedAccessDraft, setRestrictedAccessDraft] =
    useState<RestrictedAccessDraft>(EMPTY_RESTRICTED_ACCESS_DRAFT);
  const { isSaving, run } = useSaveOnce();
  const [error, setError] = useState<string | null>(null);

  const inheritVisibilityFrom: Visibility | null = failure
    ? null
    : (projects.find((p) => p.id === projectId)?.visibility ?? null);
  // A report started from a project says so up front, without opening the details.
  const projectInQuickForm = !failure && initialProjectId !== null;
  const resolvedVisibility = effectiveVisibility(visibility, inheritVisibilityFrom);

  useEffect(() => {
    getProjects({ page_size: 100 }).then((data) => setProjects(data.results));
  }, []);

  // Searched on the server: a parts library is far longer than one page of results.
  useEffect(() => {
    let active = true;
    const handle = setTimeout(
      () => {
        getComponents({ q: componentQuery.trim() || undefined }).then((data) => {
          if (active) setComponents(data.results);
        });
      },
      componentQuery ? 300 : 0,
    );
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [componentQuery]);

  function selectComponent(id: string) {
    setComponentId(id);
    setComponentName(components.find((component) => component.id === id)?.name ?? "");
  }

  async function handlePhotoSelected(file: File) {
    setPhotoProgress(0);
    setPhotoError(null);
    try {
      setPhoto(await uploadFile(file, { onProgress: setPhotoProgress }));
    } catch (err) {
      setPhotoError(errorMessage(err));
    } finally {
      setPhotoProgress(null);
    }
  }

  const fieldChanged = {
    title: title !== (failure?.title ?? ""),
    component: componentId !== (failure?.component?.id ?? null),
    project: projectId !== (failure?.project?.id ?? initialProjectId),
    aircraft: aircraft !== (failure?.aircraft ?? ""),
    date: date !== initialDate,
    photo: photo !== null,
    severity: severity !== (failure?.severity ?? "MEDIUM"),
    status: status !== (failure?.status ?? "UNDER_INVESTIGATION"),
    summary: summary !== (failure?.summary ?? ""),
    rootCause: rootCause !== (failure?.root_cause ?? ""),
    correctiveAction: correctiveAction !== (failure?.corrective_action ?? ""),
    preventiveAction: preventiveAction !== (failure?.preventive_action ?? ""),
    visibility: visibility !== (failure?.visibility ?? null),
    relations: pendingRelations.length > 0,
    restrictedAccess:
      restrictedAccessDraft.pendingAdd.length > 0 || restrictedAccessDraft.pendingRemoveGrantIds.length > 0,
  };

  const isDirty = Object.values(fieldChanged).some(Boolean);
  useUnsavedChangesGuard(isDirty);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  function buildPayload(): FailureWritePayload {
    return {
      title,
      component_id: componentId,
      project_id: projectId,
      aircraft,
      date,
      severity,
      status,
      summary,
      root_cause: rootCause,
      corrective_action: correctiveAction,
      preventive_action: preventiveAction,
      ...(visibility ? { visibility } : {}),
    };
  }

  async function syncRestrictedAccess(failureId: string) {
    for (const grantId of restrictedAccessDraft.pendingRemoveGrantIds) {
      await removeAccessGrant(grantId);
    }
    for (const user of restrictedAccessDraft.pendingAdd) {
      await addAccessGrant("failure", failureId, user.id);
    }
  }

  async function handleSave() {
    setError(null);
    try {
      await run(async ({ createdId, markCreated }) => {
        // An earlier attempt may have created the item and then failed on a
        // follow-up step - update that one instead of creating a duplicate.
        const existingId = failure?.id ?? createdId;
        const saved = existingId
          ? await updateFailure(existingId, buildPayload())
          : await createFailure({
              ...buildPayload(),
              relations: toRelationInputs(pendingRelations),
            });
        markCreated(saved.id);
        await syncRestrictedAccess(saved.id);
        try {
          if (photo) await addFailureAttachment(saved.id, photo.id);
          toast({ message: commonT("saved") });
        } catch (err) {
          // The report itself is safe, and a photo can still be added from its page.
          toast({ message: t("photoAttachFailed", { message: errorMessage(err) }), tone: "error" });
        }
        router.push(`/failures/${saved.id}`);
      });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const severityField = (
    <ChangedIndicator changed={fieldChanged.severity}>
      <Combobox
        label={t("severityLabel")}
        options={SEVERITY_VALUES.map((value) => ({
          value,
          label: severityT(value),
          ...FAILURE_SEVERITY_ICONS[value],
        }))}
        value={severity}
        onChange={(value) => setSeverity(value as FailureSeverity)}
      />
    </ChangedIndicator>
  );
  const componentField = (
    <ChangedIndicator changed={fieldChanged.component}>
      <Combobox
        label={t("componentLabel")}
        options={components.map((c) => ({ value: c.id, label: c.name }))}
        value={componentId}
        selectedLabel={componentName}
        onChange={selectComponent}
        onSearch={setComponentQuery}
      />
    </ChangedIndicator>
  );
  const projectField = (
    <ChangedIndicator changed={fieldChanged.project}>
      <Combobox
        label={t("projectLabel")}
        options={projects.map((p) => ({ value: p.id, label: p.name }))}
        value={projectId}
        onChange={setProjectId}
      />
    </ChangedIndicator>
  );
  const detailFields = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <ChangedIndicator changed={fieldChanged.status}>
          <Combobox
            label={t("statusLabel")}
            options={STATUS_VALUES.map((value) => ({ value, label: statusT(value), ...FAILURE_STATUS_ICONS[value] }))}
            value={status}
            onChange={(value) => setStatus(value as FailureStatus)}
          />
        </ChangedIndicator>
        {!projectInQuickForm && projectField}
        <ChangedIndicator changed={fieldChanged.date} className="space-y-2">
          <label className="block font-label-caps text-label-caps text-on-surface-variant">{t("dateLabel")}</label>
          <input
            type="date"
            className={INPUT_CLASS}
            value={date ?? ""}
            onChange={(e) => setDate(e.target.value || null)}
          />
        </ChangedIndicator>
        <ChangedIndicator changed={fieldChanged.aircraft}>
          <input
            className={INPUT_CLASS}
            placeholder={t("aircraftPlaceholder")}
            value={aircraft}
            onChange={(e) => setAircraft(e.target.value)}
          />
        </ChangedIndicator>
      </div>
      <ChangedIndicator changed={fieldChanged.visibility} className="w-56">
        <VisibilitySelect
          placeholder={t("visibilityLabel")}
          value={visibility}
          onChange={setVisibility}
          inheritFrom={inheritVisibilityFrom}
        />
      </ChangedIndicator>
      {resolvedVisibility === "RESTRICTED" && (
        <ChangedIndicator changed={fieldChanged.restrictedAccess}>
          <RestrictedAccessPicker
            initialGrants={failure?.restricted_to ?? []}
            value={restrictedAccessDraft}
            onChange={setRestrictedAccessDraft}
          />
        </ChangedIndicator>
      )}
    </>
  );
  const analysisFields = (
    <>
      <div className="space-y-2">
        <h3 className="font-label-caps text-label-caps text-on-surface-variant">{t("rootCauseLabel")}</h3>
        <ChangedIndicator changed={fieldChanged.rootCause}>
          <MarkdownEditor
            value={rootCause}
            onChange={setRootCause}
            placeholder={t("rootCausePlaceholder")}
            relateFrom={failure ? { type: "failure", id: failure.id } : undefined}
          />
        </ChangedIndicator>
      </div>
      <div className="space-y-2">
        <h3 className="font-label-caps text-label-caps text-on-surface-variant">{t("correctiveActionLabel")}</h3>
        <ChangedIndicator changed={fieldChanged.correctiveAction}>
          <MarkdownEditor
            value={correctiveAction}
            onChange={setCorrectiveAction}
            placeholder={t("correctiveActionPlaceholder")}
            relateFrom={failure ? { type: "failure", id: failure.id } : undefined}
          />
        </ChangedIndicator>
      </div>
      <div className="space-y-2">
        <h3 className="font-label-caps text-label-caps text-on-surface-variant">{t("preventiveActionLabel")}</h3>
        <ChangedIndicator changed={fieldChanged.preventiveAction}>
          <MarkdownEditor
            value={preventiveAction}
            onChange={setPreventiveAction}
            placeholder={t("preventiveActionPlaceholder")}
            relateFrom={failure ? { type: "failure", id: failure.id } : undefined}
          />
        </ChangedIndicator>
      </div>
    </>
  );

  return (
    <div className="space-y-4 max-w-[800px] nav-min:max-w-[1100px] mx-auto">
      <ChangedIndicator changed={fieldChanged.title}>
        <TitleInput value={title} onChange={setTitle} placeholder={t("titlePlaceholder")} autoFocus={!failure} />
      </ChangedIndicator>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {severityField}
        {componentField}
        {projectInQuickForm && projectField}
      </div>

      {failure ? (
        <>
          {detailFields}
          <div className="space-y-2">
            <h3 className="font-label-caps text-label-caps text-on-surface-variant">{t("summaryLabel")}</h3>
            <ChangedIndicator changed={fieldChanged.summary}>
              <MarkdownEditor
                value={summary}
                onChange={setSummary}
                placeholder={t("summaryPlaceholder")}
                relateFrom={failure ? { type: "failure", id: failure.id } : undefined}
              />
            </ChangedIndicator>
          </div>
          {analysisFields}
        </>
      ) : (
        <>
          <div className="space-y-2">
            <span className="block font-label-caps text-label-caps text-on-surface-variant">{t("photoLabel")}</span>
            <PhotoDropzone
              value={photo}
              onFileSelected={handlePhotoSelected}
              onUnsupportedFile={() => setPhotoError(commonT("unsupportedImageType"))}
              onRemove={photo ? () => setPhoto(null) : undefined}
              progress={photoProgress}
              alt={t("photoLabel")}
              shape="wide"
              className="h-40 w-full sm:w-80"
            />
            {photoError && (
              <p className="font-body-md text-body-md text-error" role="alert">
                {photoError}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <label htmlFor="failure-summary" className="block font-label-caps text-label-caps text-on-surface-variant">
              {t("whatHappenedLabel")}
            </label>
            <textarea
              id="failure-summary"
              className={INPUT_CLASS}
              rows={4}
              placeholder={t("summaryPlaceholder")}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </div>

          <button
            type="button"
            aria-expanded={showDetails}
            aria-controls="failure-details"
            onClick={() => {
              setShowDetails(!showDetails);
              setDetailsOpened(true);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3 text-start hover:bg-surface-container-low transition-colors"
          >
            <span>
              <span className="block font-body-md text-body-md font-semibold text-on-surface">{t("moreDetails")}</span>
              <span className="block font-body-md text-body-md text-on-surface-variant">{t("moreDetailsHint")}</span>
            </span>
            <Icon name={showDetails ? "expand_less" : "expand_more"} className="shrink-0 text-on-surface-variant" />
          </button>
          {/* Not rendered until first opened: a first-time user's markdown tips would pop up over the
              quick form. After that, hidden rather than unmounted, to keep the editors' undo history. */}
          <div id="failure-details" hidden={!showDetails} className="space-y-4">
            {detailsOpened && (
              <>
                {detailFields}
                {analysisFields}
                <ChangedIndicator changed={fieldChanged.relations}>
                  <PendingRelations sourceType="failure" value={pendingRelations} onChange={setPendingRelations} />
                </ChangedIndicator>
              </>
            )}
          </div>
        </>
      )}
      <SavingOverlay open={isSaving} />

      {error && (
        <p className="font-body-md text-body-md text-error" role="alert">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button
          onClick={handleSave}
          loading={isSaving}
          disabled={!title.trim() || photoProgress !== null || (!!failure && !isDirty)}
        >
          {isSaving ? commonT("saving") : failure ? commonT("save") : t("submitReport")}
        </Button>
      </div>
    </div>
  );
}
