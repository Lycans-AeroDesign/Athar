"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";

import { AuthAlert, AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { FloatingLabelInput } from "@/components/ui/FloatingLabelInput";
import { getPathname, Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { requestPasswordReset } from "@/lib/api/passwordReset";
import { useOrganization } from "@/lib/organization/OrganizationProvider";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Public "Forgot password?" page linked from the login page. Emails the user
// a one-time link to /reset-password - only when the server has email set
// up (settings.email_enabled); otherwise it just tells them to ask an admin,
// who can generate a link from Settings > Users. The backend answers the
// same way whether or not the email has an account, so the "check your
// inbox" message is deliberately non-committal. Same card layout as login.
export default function ForgotPasswordPage() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const { settings } = useOrganization();

  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const value = email.trim();
    if (!value) return setFieldError(t("fieldRequired"));
    if (!EMAIL_PATTERN.test(value)) return setFieldError(t("invalidEmail"));

    setIsSubmitting(true);
    try {
      const path = getPathname({ href: "/reset-password", locale });
      await requestPasswordReset(value, `${window.location.origin}${path}`, locale);
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? t("forgot.rateLimited") : t("forgot.error"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell
      title={t("forgot.title")}
      subtitle={settings?.email_enabled && !sent ? t("forgot.subtitle") : undefined}
      footer={
        <Link href="/login" className="font-medium text-primary hover:underline">
          {t("reset.backToLogin")}
        </Link>
      }
    >
      {settings && !settings.email_enabled ? (
        <p className="text-center font-body-md text-body-md text-on-surface" role="status">
          {t("forgot.askAdmin")}
        </p>
      ) : sent ? (
        <AuthAlert tone="success">{t("forgot.sent", { email: email.trim() })}</AuthAlert>
      ) : (
        <form className="space-y-5" method="post" noValidate onSubmit={handleSubmit}>
          <FloatingLabelInput
            autoComplete="email"
            error={fieldError}
            icon="mail"
            id="email"
            label={t("emailLabel")}
            name="email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldError(undefined);
            }}
          />

          {error && <AuthAlert>{error}</AuthAlert>}

          <Button type="submit" size="lg" loading={isSubmitting} disabled={!settings} className="w-full">
            {isSubmitting ? t("forgot.submitting") : t("forgot.submit")}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
