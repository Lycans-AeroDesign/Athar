"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

import { AuthAlert, AuthShell } from "@/components/auth/AuthShell";
import { SecurityNote } from "@/components/auth/SecurityNote";
import { Button } from "@/components/ui/Button";
import { FloatingLabelInput } from "@/components/ui/FloatingLabelInput";
import { Link, useRouter } from "@/i18n/navigation";
import { createOrganizationRequest, registerRequest } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthProvider";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { useOrganization } from "@/lib/organization/OrganizationProvider";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Matches accounts/serializers.py's RegisterSerializer.password min_length=8
// and organization/serializers.py's OrganizationCreateSerializer.admin_password.
const MIN_PASSWORD_LENGTH = 8;
// Matches accounts/models.py's username_validator - required at signup (see
// RegisterSerializer.username / OrganizationCreateSerializer.admin_username).
const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,30}$/;
const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 30;

type Mode = "invite" | "organization";

interface FieldErrors {
  email?: string;
  password?: string;
  invitationCode?: string;
  organizationName?: string;
  username?: string;
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const { login } = useAuth();
  const { settings } = useOrganization();
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("auth");

  // Defaults to "invite" - most visitors to a self-hosted Athar instance are
  // joining an existing team, not starting a new SaaS org. Anyone landing
  // with an invite link (?code=...) gets this anyway, and "Create a new
  // organization" is one tab click away for the rarer self-service signup.
  const [rawMode, setMode] = useState<Mode>("invite");
  const [organizationName, setOrganizationName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invitationCode, setInvitationCode] = useState(searchParams.get("code") ?? "");
  // True only while the code still matches what the invite link handed us -
  // clears as soon as the visitor edits it, so the highlight always means
  // "this came from your link", never "this happens to look prefilled".
  const [codeAutoFilled, setCodeAutoFilled] = useState(() => Boolean(searchParams.get("code")));
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Undefined (not yet loaded) defaults to shown, matching the backend's own
  // ENABLE_ORGANIZATION_REGISTRATION default (True) - only an explicit
  // `false` from the settings fetch hides the tab.
  const organizationSignupEnabled = settings?.organization_registration_enabled !== false;

  // Settings can finish loading (or the URL can carry mode=organization)
  // after the tab is already showing - fall back to "invite" rather than
  // leave the visitor stuck on a tab that always 404s. Derived at render
  // time (not synced via an effect) since this just clamps already-known
  // state instead of reacting to anything external.
  const mode: Mode = rawMode === "organization" && !organizationSignupEnabled ? "invite" : rawMode;

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedUsername = username.trim();
    if (!trimmedUsername) errors.username = t("fieldRequired");
    else if (trimmedUsername.length < MIN_USERNAME_LENGTH)
      errors.username = t("usernameTooShort", { min: MIN_USERNAME_LENGTH });
    else if (trimmedUsername.length > MAX_USERNAME_LENGTH)
      errors.username = t("usernameTooLong", { max: MAX_USERNAME_LENGTH });
    else if (!USERNAME_PATTERN.test(trimmedUsername)) errors.username = t("invalidUsername");
    if (!email.trim()) errors.email = t("fieldRequired");
    else if (!EMAIL_PATTERN.test(email)) errors.email = t("invalidEmail");
    if (!password) errors.password = t("fieldRequired");
    else if (password.length < MIN_PASSWORD_LENGTH) {
      errors.password = t("passwordTooShort", { min: MIN_PASSWORD_LENGTH });
    }
    if (mode === "invite" && !invitationCode.trim()) errors.invitationCode = t("fieldRequired");
    if (mode === "organization" && !organizationName.trim()) errors.organizationName = t("fieldRequired");
    return errors;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (mode === "invite") {
        await registerRequest({
          email,
          password,
          invitation_code: invitationCode,
          first_name: firstName,
          last_name: lastName,
          username: username.trim(),
        });
      } else {
        await createOrganizationRequest({
          name: organizationName,
          admin_email: email,
          admin_password: password,
          admin_first_name: firstName,
          admin_last_name: lastName,
          admin_username: username.trim(),
        });
      }
      // Neither endpoint logs the caller in (see lib/api/auth.ts) - log in
      // with the same credentials to actually start the session.
      await login(email, password);
      router.push(safeRedirectPath(searchParams.get("next")));
    } catch (err) {
      // Organization mode's fields are "admin_username"/"admin_email"/
      // "admin_password" server-side (see OrganizationCreateSerializer) but
      // this form has one shared input for each either way - normalize both
      // to the same fieldErrors keys.
      const fields = err instanceof ApiError ? err.fields : {};
      const serverFieldErrors: FieldErrors = {
        username: fields.username ?? fields.admin_username,
        email: fields.email ?? fields.admin_email,
        password: fields.password ?? fields.admin_password,
      };
      if (serverFieldErrors.username || serverFieldErrors.email || serverFieldErrors.password) {
        setFieldErrors((prev) => ({ ...prev, ...serverFieldErrors }));
      } else {
        setError(err instanceof ApiError ? err.message : t("register.error"));
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const next = searchParams.get("next");

  return (
    <AuthShell
      title={settings?.name ?? "Athar"}
      subtitle={t("register.tagline")}
      accentSubtitle
      footer={
        <>
          {t("register.hasAccount")}{" "}
          <Link
            href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
            className="font-medium text-primary hover:underline"
          >
            {t("register.loginLink")}
          </Link>
        </>
      }
    >
      {organizationSignupEnabled && (
        <div className="flex bg-surface-container rounded-lg p-1 mb-6" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "invite"}
            onClick={() => setMode("invite")}
            className={`flex-1 py-2 rounded-md font-label-caps text-label-caps uppercase transition-colors ${
              mode === "invite"
                ? "bg-surface-container-lowest text-primary shadow-[0_1px_3px_0_rgba(0,0,0,0.08)]"
                : "text-on-surface-variant"
            }`}
          >
            {t("register.modeInvite")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "organization"}
            onClick={() => setMode("organization")}
            className={`flex-1 py-2 rounded-md font-label-caps text-label-caps uppercase transition-colors ${
              mode === "organization"
                ? "bg-surface-container-lowest text-primary shadow-[0_1px_3px_0_rgba(0,0,0,0.08)]"
                : "text-on-surface-variant"
            }`}
          >
            {t("register.modeOrganization")}
          </button>
        </div>
      )}

      {/* method="post" - see the login page's form for why. */}
      <form className="space-y-5" method="post" noValidate onSubmit={handleSubmit}>
        <div className="space-y-1">
          {mode === "organization" && (
            <FloatingLabelInput
              autoComplete="organization"
              error={fieldErrors.organizationName}
              icon="architecture"
              id="organizationName"
              label={t("register.organizationNameLabel")}
              name="organizationName"
              value={organizationName}
              onChange={(e) => {
                setOrganizationName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, organizationName: undefined }));
              }}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FloatingLabelInput
              autoComplete="given-name"
              id="firstName"
              label={t("register.firstNameLabel")}
              name="firstName"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
            <FloatingLabelInput
              autoComplete="family-name"
              id="lastName"
              label={t("register.lastNameLabel")}
              name="lastName"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>

          <FloatingLabelInput
            autoComplete="username"
            error={fieldErrors.username}
            icon="account"
            id="username"
            label={t("register.usernameLabel")}
            name="username"
            minLength={MIN_USERNAME_LENGTH}
            maxLength={MAX_USERNAME_LENGTH}
            required
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setFieldErrors((prev) => ({ ...prev, username: undefined }));
            }}
          />

          <FloatingLabelInput
            autoComplete="email"
            error={fieldErrors.email}
            icon="mail"
            id="email"
            label={t("emailLabel")}
            name="email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
          />

          <FloatingLabelInput
            autoComplete="new-password"
            error={fieldErrors.password}
            icon="lock"
            id="password"
            label={t("passwordLabel")}
            name="password"
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }}
          />

          {mode === "invite" && (
            <FloatingLabelInput
              autoComplete="off"
              className={codeAutoFilled ? "ring-2 ring-primary/60 border-primary" : undefined}
              error={fieldErrors.invitationCode}
              hint={codeAutoFilled ? t("register.invitationCodePrefilled") : undefined}
              icon="label"
              id="invitationCode"
              label={t("register.invitationCodeLabel")}
              name="invitationCode"
              value={invitationCode}
              onChange={(e) => {
                setInvitationCode(e.target.value);
                setCodeAutoFilled(false);
                setFieldErrors((prev) => ({ ...prev, invitationCode: undefined }));
              }}
            />
          )}
        </div>

        {error && <AuthAlert>{error}</AuthAlert>}

        <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
          {isSubmitting
            ? t("register.submitting")
            : mode === "organization"
              ? t("register.submitOrganization")
              : t("register.submit")}
        </Button>

        <SecurityNote />
      </form>
    </AuthShell>
  );
}
