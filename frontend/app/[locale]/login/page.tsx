"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

import { AuthAlert, AuthShell } from "@/components/auth/AuthShell";
import { SecurityNote } from "@/components/auth/SecurityNote";
import { Button } from "@/components/ui/Button";
import { FloatingLabelInput } from "@/components/ui/FloatingLabelInput";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthProvider";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { useOrganization } from "@/lib/organization/OrganizationProvider";

interface FieldErrors {
  identifier?: string;
  password?: string;
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const { login } = useAuth();
  const { settings } = useOrganization();
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("auth");

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    if (!identifier.trim()) errors.identifier = t("fieldRequired");
    if (!password) errors.password = t("fieldRequired");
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
      // The wire field is still called "email" (see backend/accounts/serializers.py's
      // CustomTokenObtainPairSerializer / User.USERNAME_FIELD) - the backend's
      // EmailOrUsernameBackend treats its value as either credential, so this
      // can be an email address or a username.
      await login(identifier, password);
      router.push(safeRedirectPath(searchParams.get("next")));
    } catch (err) {
      // A 429 (rate limited) isn't a credentials problem - telling them
      // apart avoids "Invalid email/username or password" showing for a
      // burst of attempts that were never actually checked against the
      // database.
      setError(err instanceof ApiError && err.status === 429 ? t("login.rateLimited") : t("login.error"));
    } finally {
      setIsSubmitting(false);
    }
  }

  const next = searchParams.get("next");

  return (
    <AuthShell
      title={settings?.name ?? "Athar"}
      subtitle={t("login.tagline")}
      accentSubtitle
      footer={
        <>
          {t("login.needAccount")}{" "}
          <Link
            href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}
            className="font-medium text-primary hover:underline"
          >
            {t("login.registerLink")}
          </Link>
        </>
      }
      credit={
        <a
          className="font-label-caps text-label-caps text-on-surface-variant/80 uppercase transition-colors hover:text-primary"
          href="https://lycansteam.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("login.credit")}
        </a>
      }
    >
      {/* method="post": if this is submitted before hydration (slow network,
          JS still loading), the browser's native fallback must never be a
          GET - that would put the password in the URL, browser history
          and server access logs. */}
      <form className="space-y-5" method="post" noValidate onSubmit={handleSubmit}>
        <div className="space-y-1">
          <FloatingLabelInput
            autoComplete="username"
            error={fieldErrors.identifier}
            icon="account"
            id="identifier"
            label={t("login.identifierLabel")}
            name="identifier"
            type="text"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
            }}
          />

          <FloatingLabelInput
            autoComplete="current-password"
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
          <div className="flex justify-end">
            <Link href="/forgot-password" className="font-body-md text-body-md text-primary hover:underline">
              {t("login.forgotPassword")}
            </Link>
          </div>
        </div>

        {error && <AuthAlert>{error}</AuthAlert>}

        <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
          {isSubmitting ? t("login.submitting") : t("login.submit")}
        </Button>

        <SecurityNote />
      </form>
    </AuthShell>
  );
}
