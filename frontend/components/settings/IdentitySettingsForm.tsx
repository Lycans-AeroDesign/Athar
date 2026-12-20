"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";

import { BrandingPreview, SettingsWithPreview } from "@/components/settings/BrandingPreview";
import { Button } from "@/components/ui/Button";
import { ChangedIndicator } from "@/components/ui/ChangedIndicator";
import { Icon } from "@/components/ui/Icon";
import { PhotoDropzone } from "@/components/ui/PhotoDropzone";
import { clearUploadLimitCache, uploadFile } from "@/lib/api/files";
import { updateBrandingSettings, updateGeneralSettings } from "@/lib/api/organization";
import type { OrganizationSettings, StoredFileRef } from "@/lib/api/types";
import { errorMessage } from "@/lib/errors";
import { hasLowContrast } from "@/lib/theme/brandColors";
import { toast } from "@/lib/toast";

// The live per-org upload limit follows settings.effective_max_upload_size_mb;
// the platform default it falls back to comes from the settings payload too,
// so nothing here is hardcoded (owner of the backend rule:
// files/serializers.py's validate_file).

interface IdentitySettingsFormProps {
  settings: OrganizationSettings;
  onUpdate: (settings: OrganizationSettings) => void;
  /** organization.manage - the name saves through the General endpoint. */
  canEditName: boolean;
  /** branding.manage - logo, favicon, and colors save through the Branding endpoint. */
  canEditBranding: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
}

// Organization > Identity & Branding - the org name plus its logo, favicon,
// and colors on one page, so the live preview beside it reflects all of
// them together. The name and the branding fields are still two backend
// endpoints with separate permissions (see organization/views.py), so each
// half is gated on its own and Save only calls the endpoint(s) whose fields
// actually changed.
export function IdentitySettingsForm({
  settings,
  onUpdate,
  canEditName,
  canEditBranding,
  onDirtyChange,
}: IdentitySettingsFormProps) {
  const t = useTranslations("settings.branding");
  const generalT = useTranslations("settings.general");
  const commonT = useTranslations("common");
  const [name, setName] = useState(settings.name);
  // Empty string = "use the server default" (the backend's null override).
  const [uploadLimitMb, setUploadLimitMb] = useState<string>(
    settings.max_upload_size_mb != null ? String(settings.max_upload_size_mb) : "",
  );
  const [uploadLimitError, setUploadLimitError] = useState<string | null>(null);
  const [primaryColor, setPrimaryColor] = useState(settings.primary_color);
  const [secondaryColor, setSecondaryColor] = useState(settings.secondary_color);
  const [primaryColorDark, setPrimaryColorDark] = useState(settings.primary_color_dark);
  const [secondaryColorDark, setSecondaryColorDark] = useState(settings.secondary_color_dark);
  // undefined = unchanged from saved settings; null = explicitly cleared;
  // StoredFileRef = a newly uploaded file staged but not yet saved.
  const [pendingLogo, setPendingLogo] = useState<StoredFileRef | null | undefined>(undefined);
  const [pendingFavicon, setPendingFavicon] = useState<StoredFileRef | null | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [logoUploadProgress, setLogoUploadProgress] = useState<number | null>(null);
  const [faviconUploadProgress, setFaviconUploadProgress] = useState<number | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [faviconError, setFaviconError] = useState<string | null>(null);

  const nameChanged = name !== settings.name;
  // The override stored client-side: "" (unset) maps to null; a number maps
  // to itself. Only genuinely different values make the form dirty.
  const parsedUploadLimit =
    uploadLimitMb.trim() === "" ? null : Number.isFinite(Number(uploadLimitMb)) ? Number(uploadLimitMb) : NaN;
  const uploadLimitChanged = parsedUploadLimit !== settings.max_upload_size_mb;
  const brandingChanged =
    primaryColor !== settings.primary_color ||
    secondaryColor !== settings.secondary_color ||
    primaryColorDark !== settings.primary_color_dark ||
    secondaryColorDark !== settings.secondary_color_dark ||
    pendingLogo !== undefined ||
    pendingFavicon !== undefined;
  const isDirty = nameChanged || uploadLimitChanged || brandingChanged;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const displayedLogo = pendingLogo !== undefined ? pendingLogo : settings.logo;
  const displayedFavicon = pendingFavicon !== undefined ? pendingFavicon : settings.favicon;

  async function handleLogoSelected(file: File) {
    setLogoUploadProgress(0);
    setLogoError(null);
    try {
      // Uploading stages the file (and lets us preview it) - it isn't
      // assigned as the org's logo until Save Changes is clicked.
      const uploaded = await uploadFile(file, { onProgress: setLogoUploadProgress });
      setPendingLogo(uploaded);
    } catch (err) {
      setLogoError(errorMessage(err));
    } finally {
      setLogoUploadProgress(null);
    }
  }

  async function handleFaviconSelected(file: File) {
    setFaviconUploadProgress(0);
    setFaviconError(null);
    try {
      const uploaded = await uploadFile(file, { onProgress: setFaviconUploadProgress });
      setPendingFavicon(uploaded);
    } catch (err) {
      setFaviconError(errorMessage(err));
    } finally {
      setFaviconUploadProgress(null);
    }
  }

  async function handleSave() {
    setIsSaving(true);
    setUploadLimitError(null);
    try {
      // Client-side mirror of the backend's 1..ceiling validation (the
      // number input's min/max already block most of it).
      if (
        parsedUploadLimit !== null &&
        (!Number.isInteger(parsedUploadLimit) ||
          parsedUploadLimit < 1 ||
          parsedUploadLimit > settings.max_upload_size_ceiling)
      ) {
        setUploadLimitError(generalT("uploadLimitInvalid", { max: settings.max_upload_size_ceiling }));
        return;
      }
      const generalUpdate = {
        ...(nameChanged ? { name } : {}),
        ...(uploadLimitChanged ? { max_upload_size_mb: parsedUploadLimit } : {}),
      };
      if (Object.keys(generalUpdate).length > 0) {
        onUpdate(await updateGeneralSettings(generalUpdate));
        // The org limit every upload site checks is cached client-side.
        clearUploadLimitCache();
      }
      if (brandingChanged) {
        onUpdate(
          await updateBrandingSettings({
            primary_color: primaryColor,
            secondary_color: secondaryColor,
            primary_color_dark: primaryColorDark,
            secondary_color_dark: secondaryColorDark,
            ...(pendingLogo !== undefined ? { logo_id: pendingLogo?.id ?? null } : {}),
            ...(pendingFavicon !== undefined ? { favicon_id: pendingFavicon?.id ?? null } : {}),
          }),
        );
        setPendingLogo(undefined);
        setPendingFavicon(undefined);
      }
      toast({ message: commonT("saved") });
    } finally {
      setIsSaving(false);
    }
  }

  function handleDiscard() {
    setName(settings.name);
    setUploadLimitMb(settings.max_upload_size_mb != null ? String(settings.max_upload_size_mb) : "");
    setUploadLimitError(null);
    setPrimaryColor(settings.primary_color);
    setSecondaryColor(settings.secondary_color);
    setPrimaryColorDark(settings.primary_color_dark);
    setSecondaryColorDark(settings.secondary_color_dark);
    setPendingLogo(undefined);
    setPendingFavicon(undefined);
  }

  return (
    <SettingsWithPreview
      preview={
        <BrandingPreview
          orgName={name}
          logo={displayedLogo}
          primaryColor={primaryColor}
          secondaryColor={secondaryColor}
          primaryColorDark={primaryColorDark}
          secondaryColorDark={secondaryColorDark}
        />
      }
    >
      <div className="space-y-6">
        <div className="bg-surface rounded-xl border border-outline-variant p-6 space-y-2">
          <label className="block font-label-caps text-label-caps text-on-surface-variant">
            {generalT("nameLabel")}
          </label>
          <ChangedIndicator changed={nameChanged}>
            <input
              className="block w-full px-4 py-2 font-body-md text-body-md text-on-surface bg-surface-container border border-outline-variant rounded-lg focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-colors disabled:opacity-60"
              disabled={!canEditName}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </ChangedIndicator>
        </div>

        {canEditName && (
          <div className="bg-surface rounded-xl border border-outline-variant p-6 space-y-2">
            <label className="block font-label-caps text-label-caps text-on-surface-variant">
              {generalT("uploadLimitLabel")}
            </label>
            <ChangedIndicator changed={uploadLimitChanged}>
              <input
                type="number"
                min={1}
                max={settings.max_upload_size_ceiling}
                step={1}
                className="block w-full px-4 py-2 font-body-md text-body-md text-on-surface bg-surface-container border border-outline-variant rounded-lg focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-colors disabled:opacity-60 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                value={uploadLimitMb}
                onChange={(e) => {
                  setUploadLimitMb(e.target.value);
                  setUploadLimitError(null);
                }}
              />
            </ChangedIndicator>
            <p
              className={`font-body-md text-body-md ${uploadLimitError ? "text-error" : "text-on-surface-variant"}`}
              role={uploadLimitError ? "alert" : undefined}
            >
              {uploadLimitError ??
                generalT("uploadLimitDescription", { default: settings.max_upload_size_platform_default })}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 @md:grid-cols-2 gap-6">
          <div className="bg-surface rounded-xl border border-outline-variant p-6 space-y-4">
            <div>
              <h2 className="font-headline-md text-headline-md text-on-surface">{t("logoTitle")}</h2>
              <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                {t("logoDescription", { maxSize: settings.effective_max_upload_size_mb })}
              </p>
            </div>
            <ChangedIndicator changed={pendingLogo !== undefined} className="inline-block">
              <PhotoDropzone
                value={displayedLogo}
                onFileSelected={handleLogoSelected}
                onUnsupportedFile={() => setLogoError(commonT("unsupportedImageType"))}
                disabled={!canEditBranding}
                progress={logoUploadProgress}
                alt={t("logoTitle")}
                fit="contain"
                className="h-36 w-36"
              />
            </ChangedIndicator>
            {logoError && (
              <p className="font-body-md text-body-md text-error" role="alert">
                {logoError}
              </p>
            )}
          </div>

          <div className="bg-surface rounded-xl border border-outline-variant p-6 space-y-4">
            <div>
              <h2 className="font-headline-md text-headline-md text-on-surface">{t("faviconTitle")}</h2>
              <p className="font-body-md text-body-md text-on-surface-variant mt-1">{t("faviconDescription")}</p>
            </div>
            <ChangedIndicator changed={pendingFavicon !== undefined} className="inline-block">
              <PhotoDropzone
                value={displayedFavicon}
                onFileSelected={handleFaviconSelected}
                onUnsupportedFile={() => setFaviconError(commonT("unsupportedImageType"))}
                disabled={!canEditBranding}
                progress={faviconUploadProgress}
                alt={t("faviconTitle")}
                fit="contain"
                className="h-28 w-28"
              />
            </ChangedIndicator>
            {faviconError && (
              <p className="font-body-md text-body-md text-error" role="alert">
                {faviconError}
              </p>
            )}
          </div>
        </div>

        {/* Its own container: the form shares its width with the preview, so the color pairs go
            side by side only when this card has room, whatever the window width. */}
        <div className="@container bg-surface rounded-xl border border-outline-variant p-6 space-y-6">
          <div>
            <h2 className="font-headline-md text-headline-md text-on-surface">{t("colorsTitle")}</h2>
            <p className="font-body-md text-body-md text-on-surface-variant mt-1">{t("colorsDescription")}</p>
          </div>

          <div className="space-y-3">
            <h3 className="font-label-caps text-label-caps text-on-surface-variant">{t("lightThemeLabel")}</h3>
            <div className="grid grid-cols-1 @md:grid-cols-2 gap-4">
              <ColorInputField
                label={t("primaryAccent")}
                value={primaryColor}
                onChange={setPrimaryColor}
                changed={primaryColor !== settings.primary_color}
                canEdit={canEditBranding}
              />
              <ColorInputField
                label={t("secondaryColor")}
                value={secondaryColor}
                onChange={setSecondaryColor}
                changed={secondaryColor !== settings.secondary_color}
                canEdit={canEditBranding}
              />
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-label-caps text-label-caps text-on-surface-variant">{t("darkThemeLabel")}</h3>
            <div className="grid grid-cols-1 @md:grid-cols-2 gap-4">
              <ColorInputField
                label={t("primaryAccent")}
                value={primaryColorDark}
                onChange={setPrimaryColorDark}
                changed={primaryColorDark !== settings.primary_color_dark}
                canEdit={canEditBranding}
              />
              <ColorInputField
                label={t("secondaryColor")}
                value={secondaryColorDark}
                onChange={setSecondaryColorDark}
                changed={secondaryColorDark !== settings.secondary_color_dark}
                canEdit={canEditBranding}
              />
            </div>
          </div>
        </div>

        {(canEditName || canEditBranding) && (
          <div className="flex items-center gap-4">
            <Button variant="secondary" onClick={handleDiscard} disabled={!isDirty}>
              {commonT("discard")}
            </Button>
            <Button onClick={handleSave} disabled={!isDirty || isSaving}>
              {isSaving ? commonT("saving") : commonT("save")}
            </Button>
          </div>
        )}
      </div>
    </SettingsWithPreview>
  );
}

interface ColorInputFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  canEdit: boolean;
  changed: boolean;
}

function ColorInputField({ label, value, onChange, canEdit, changed }: ColorInputFieldProps) {
  const t = useTranslations("settings.branding");
  const lowContrast = hasLowContrast(value);
  const inputId = useId();

  return (
    <div className="space-y-2 min-w-0">
      <label htmlFor={inputId} className="block font-label-caps text-label-caps text-on-surface-variant">
        {label}
      </label>
      {/* Swatch and hex box share one fixed height (h-10) so they line up; min-w-0 lets the hex
          box shrink in a narrow column instead of overflowing into the next field. */}
      <ChangedIndicator changed={changed} className="flex items-center gap-2 min-w-0">
        <input
          type="color"
          aria-label={label}
          // Strips the browser's default inner padding/border so the swatch
          // fills the whole box instead of sitting inset inside it.
          className="h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-outline-variant bg-transparent p-0 disabled:cursor-not-allowed disabled:opacity-60 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-none [&::-moz-color-swatch]:border-none [&::-moz-color-swatch]:rounded-none"
          disabled={!canEdit}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          id={inputId}
          spellCheck={false}
          autoComplete="off"
          className="h-10 min-w-0 w-full flex-1 px-3 font-mono-sm text-mono-sm text-on-surface bg-surface-container border border-outline-variant rounded-lg focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-colors disabled:opacity-60"
          disabled={!canEdit}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </ChangedIndicator>
      {lowContrast && (
        <p className="flex items-center gap-1 font-body-md text-body-md text-error" role="alert">
          <Icon name="report_problem" size={14} />
          {t("lowContrastWarning")}
        </p>
      )}
    </div>
  );
}
