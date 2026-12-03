"use client";

import { useLocale } from "next-intl";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/ui/BrandMark";
import { Icon } from "@/components/ui/Icon";
import { apiUrl } from "@/lib/api/client";
import { useOrganization } from "@/lib/organization/OrganizationProvider";

// Faint engineering-paper grid behind the card, fading out from the centre.
// Built from the outline token so it follows light/dark theme automatically.
const GRID_LINE = "color-mix(in srgb, var(--color-outline-variant) 45%, transparent)";
const GRID_STYLE = {
  backgroundImage: `linear-gradient(to right, ${GRID_LINE} 1px, transparent 1px), linear-gradient(to bottom, ${GRID_LINE} 1px, transparent 1px)`,
  backgroundSize: "32px 32px",
  maskImage: "radial-gradient(ellipse 70% 60% at 50% 40%, black 20%, transparent 75%)",
  WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 40%, black 20%, transparent 75%)",
} as const;

interface AuthShellProps {
  /** Page heading, shown under the logo above the card. */
  title: ReactNode;
  subtitle?: ReactNode;
  /** Render the subtitle in the italic accent face (English only - the
   * accent font has no Arabic glyphs). Used for the brand tagline. */
  accentSubtitle?: boolean;
  /** The form and anything else that belongs inside the card. */
  children: ReactNode;
  /** Secondary navigation under the card ("No account? Register"). */
  footer?: ReactNode;
  /** Small print at the very bottom of the page. */
  credit?: ReactNode;
}

/** Shared layout for the public auth pages (login, register, forgot and
 * reset password): org logo and heading above a single card. */
export function AuthShell({ title, subtitle, accentSubtitle = false, children, footer, credit }: AuthShellProps) {
  const { settings } = useOrganization();
  const locale = useLocale();
  const accent = accentSubtitle && locale === "en";

  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-surface px-4 py-12 font-body-md text-body-md text-on-surface">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10" style={GRID_STYLE} />

      <div className="w-full max-w-md">
        <header className="mb-8 flex flex-col items-center text-center">
          {settings?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- external backend URL, not a local asset next/image can optimize.
            <img src={apiUrl(settings.logo_url)} alt={settings.name} className="mb-5 h-14 w-14 object-contain" />
          ) : (
            <BrandMark className="mb-5 h-14 w-14 rounded-xl" />
          )}
          <h1 className="font-headline-lg text-headline-lg text-on-surface text-balance">{title}</h1>
          {subtitle && (
            <p
              className={`mt-1.5 max-w-sm text-on-surface-variant text-pretty ${
                accent ? "font-accent italic text-body-lg" : "font-body-md text-body-md"
              }`}
            >
              {subtitle}
            </p>
          )}
        </header>

        <div className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] sm:p-8">
          {children}
        </div>

        {footer && <div className="mt-6 text-center font-body-md text-body-md text-on-surface-variant">{footer}</div>}
      </div>

      {credit && <div className="mt-12 text-center">{credit}</div>}
    </main>
  );
}

/** Form-level error/status message inside an auth card. */
export function AuthAlert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "success" }) {
  const isError = tone === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-lg px-3 py-2.5 font-body-md text-body-md ${
        isError ? "bg-error-container text-on-error-container" : "bg-surface-container text-on-surface"
      }`}
    >
      <Icon name={isError ? "warning" : "check_circle"} size={18} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
