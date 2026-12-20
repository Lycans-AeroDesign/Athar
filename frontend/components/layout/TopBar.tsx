"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { GlobalSearch } from "@/components/layout/GlobalSearch";
import { NewMenu } from "@/components/layout/NewMenu";
import { Avatar } from "@/components/ui/Avatar";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Icon } from "@/components/ui/Icon";
import { Menu } from "@/components/ui/Menu";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeNames, locales, type Locale } from "@/i18n/request";
import { updateMe } from "@/lib/api/accounts";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatPersonName } from "@/lib/format";
import { runProductTour } from "@/lib/onboarding/tour";
import { useOrganization } from "@/lib/organization/OrganizationProvider";
import type { ThemePreference } from "@/lib/theme/theme";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { openWhatsNew } from "@/lib/whatsNew";

interface TopBarProps {
  /** Opens the off-canvas SideNav drawer below the `lg` breakpoint (see the (protected) layout). */
  onOpenMenu: () => void;
  /** Closes that same drawer - needed here too so a manual tour replay (below) can
   * close it again once the tour walks past the sidebar steps. */
  onCloseMenu: () => void;
  /** The desktop side menu is collapsed: its brand name then sits at the start of this bar. */
  navCollapsed?: boolean;
}

export function TopBar({ onOpenMenu, onCloseMenu, navCollapsed = false }: TopBarProps) {
  const { user, logout, updateUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { settings } = useOrganization();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("topbar");
  const tourT = useTranslations("tour");
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  async function handleLogout() {
    await logout();
    router.push("/login");
  }

  function handleStartTour() {
    if (!user) return;
    runProductTour(
      tourT,
      () => {
        updateMe({ preferences: { ...user.preferences, has_completed_tour: true } }).then(updateUser);
      },
      { openMobileNav: onOpenMenu, closeMobileNav: onCloseMenu },
    );
  }

  const displayName = formatPersonName(user) ?? "";
  // The free-text team role (e.g. "Lead Systems Integration") is the primary
  // subtitle when the user has set one; RBAC role names are the fallback so
  // this line isn't empty for accounts that haven't.
  const subtitle = user?.title || (user?.roles?.length ? user.roles.join(", ") : "");

  return (
    <header className="bg-surface text-primary font-label-caps text-label-caps border-b border-outline-variant flex items-center justify-between gap-2 px-4 sm:px-6 h-16 z-10">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label={t("openMenu")}
        className="lg:hidden shrink-0 text-on-surface-variant hover:text-primary opacity-80 hover:opacity-100 transition-opacity"
      >
        <Icon name="menu" />
      </button>

      {/* Holds the space for the collapsed side menu's brand name, which SideNav draws over the
          start of this bar - the same width as the name's box there (w-[148px]). */}
      {navCollapsed && <span aria-hidden="true" className="hidden lg:block shrink-0 w-[148px] me-2" />}

      <div className="flex-1 flex items-center max-w-2xl" data-tour="global-search">
        <GlobalSearch />
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <NewMenu />
        {/* Notifications button hidden until the feature is implemented - see t("notifications"), kept in messages for when it returns. */}
        <Menu
          trigger={
            <button
              className="flex items-center gap-2 rounded-xl ps-1 sm:ps-3 pe-1 sm:pe-2 py-1 hover:bg-surface-container-high transition-colors cursor-pointer"
              type="button"
              aria-label={t("accountMenu")}
              data-tour="account-menu"
            >
              <Icon name="expand_more" size={18} className="hidden sm:block text-on-surface-variant shrink-0" />
              <span className="hidden sm:flex flex-col items-end min-w-0 max-w-48 leading-tight text-end">
                <span className="max-w-full truncate font-body-md text-body-md font-semibold text-on-surface">
                  {displayName}
                </span>
                {subtitle && (
                  <span className="max-w-full truncate text-[11px] font-normal tracking-normal text-on-surface-variant">
                    {subtitle}
                  </span>
                )}
              </span>
              <Avatar person={user} size="sm" />
            </button>
          }
          header={user?.email}
          items={[
            { label: t("myAccount"), icon: "account", onSelect: () => router.push("/account") },
            { label: t("settings"), icon: "settings", onSelect: () => router.push("/settings") },
            { label: t("policies"), icon: "gavel", onSelect: () => router.push("/policies") },
            ...(settings?.product_tour_enabled
              ? [{ label: t("takeTour"), icon: "travel_explore", onSelect: handleStartTour }]
              : []),
            { label: t("whatsNew"), icon: "auto_awesome", onSelect: openWhatsNew },
            { type: "separator" },
            {
              type: "submenu",
              label: t("theme"),
              icon: "dark_mode",
              value: theme,
              onChange: (value) => setTheme(value as ThemePreference),
              options: [
                { value: "light", label: t("themeLight"), icon: "light_mode" },
                { value: "dark", label: t("themeDark"), icon: "dark_mode" },
                { value: "system", label: t("themeSystem"), icon: "computer" },
              ],
            },
            {
              type: "submenu",
              label: t("language"),
              icon: "language",
              value: locale,
              onChange: (value) => router.replace(pathname, { locale: value as Locale }),
              options: locales.map((code) => ({ value: code, label: localeNames[code] })),
            },
            { type: "separator" },
            { label: t("logout"), icon: "logout", onSelect: () => setConfirmLogoutOpen(true), danger: true },
          ]}
        />
      </div>

      <ConfirmModal
        open={confirmLogoutOpen}
        onOpenChange={setConfirmLogoutOpen}
        title={t("logoutConfirmTitle")}
        description={t("logoutConfirmDescription", { orgName: settings?.name ?? "Athar" })}
        confirmLabel={t("logoutConfirmAction")}
        danger
        onConfirm={handleLogout}
      />
    </header>
  );
}
