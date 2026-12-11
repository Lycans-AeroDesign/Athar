"use client";

import { useTranslations } from "next-intl";
import { Fragment, useEffect, useRef, useState, type FocusEvent, type PointerEvent } from "react";

import { Can } from "@/components/auth/Can";
import { BrandMark } from "@/components/ui/BrandMark";
import { Icon } from "@/components/ui/Icon";
import { Tooltip } from "@/components/ui/Tooltip";
import { Link, usePathname } from "@/i18n/navigation";
import { apiUrl } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useOrganization } from "@/lib/organization/OrganizationProvider";

interface NavItem {
  href: string;
  labelKey: string;
  icon: string;
  /** Omit for anything every authenticated user can see; set it once the backing endpoint
   * enforces a permission, so users who'd get a 403 don't see the item. */
  permission?: string;
  /** Draws a divider above the item (Bookmarks starts the personal features). */
  separatorBefore?: boolean;
  /** Maps to a step target in lib/onboarding/tour.ts (data-tour="<tourId>"). */
  tourId?: string;
  /** Active on every page under href, not only href itself. */
  matchPrefix?: boolean;
  superuserOnly?: boolean;
}

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { href: "/", labelKey: "dashboard", icon: "dashboard", tourId: "nav-dashboard" },
  { href: "/knowledge", labelKey: "knowledge", icon: "menu_book", tourId: "nav-knowledge" },
  {
    href: "/projects",
    labelKey: "projects",
    icon: "architecture",
    permission: "project.read",
    tourId: "nav-projects",
  },
  {
    href: "/components",
    labelKey: "components",
    icon: "settings_input_component",
    permission: "component.read",
    tourId: "nav-components",
  },
  { href: "/sops", labelKey: "sops", icon: "description", permission: "sop.read", tourId: "nav-sops" },
  {
    href: "/failures",
    labelKey: "failures",
    icon: "report_problem",
    permission: "failure.read",
    tourId: "nav-failures",
  },
  { href: "/tests", labelKey: "tests", icon: "science", permission: "test.read", tourId: "nav-tests" },
  {
    href: "/documents",
    labelKey: "documents",
    icon: "folder",
    permission: "document.read",
    tourId: "nav-documents",
  },
  {
    href: "/training",
    labelKey: "training",
    icon: "school",
    permission: "training.read",
    tourId: "nav-training",
  },
  { href: "/bookmarks", labelKey: "bookmarks", icon: "bookmark", separatorBefore: true, tourId: "nav-bookmarks" },
  { href: "/trash", labelKey: "trash", icon: "delete", tourId: "nav-trash" },
];

// Pinned to the bottom, under their own divider, in both the expanded and the collapsed menu.
const BOTTOM_ITEMS: ReadonlyArray<NavItem> = [
  { href: "/platform", labelKey: "platform", icon: "admin_panel_settings", matchPrefix: true, superuserOnly: true },
  { href: "/settings", labelKey: "settings", icon: "settings", matchPrefix: true, tourId: "nav-settings" },
  { href: "/help", labelKey: "help", icon: "help", tourId: "nav-help" },
];

// A pointer just passing over the rail shouldn't flash the preview open, and a small wobble
// outside it shouldn't snap it shut.
const PREVIEW_OPEN_DELAY_MS = 150;
const PREVIEW_CLOSE_DELAY_MS = 200;

// One easing for every part of the menu, matching lib/useSlideTransition.ts, so the menu's edge
// and the page column move as one.
const MOTION = "duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none";

interface SideNavProps {
  /** Below `lg`: whether the off-canvas drawer is open. At `lg`+ with the menu collapsed, it opens
   * the preview instead - which is how the product tour gets labelled items to point at. */
  open: boolean;
  onClose: () => void;
  /** At `lg`+: the menu is an icon rail (the page column gets the width back). Ignored below
   * `lg`, where the drawer is always full width. */
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}

export function SideNav({ open, onClose, collapsed, onCollapsedChange }: SideNavProps) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const modalT = useTranslations("modal");
  const { settings } = useOrganization();
  const { user } = useAuth();

  // The preview: the full menu floating over the page while the rail is collapsed. The page
  // column keeps its collapsed width, so nothing underneath reflows.
  const [hoverOpen, setHoverOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewing = collapsed && (hoverOpen || open);
  // Only the width follows the preview: the brand keeps its compact place in the top row, so it
  // doesn't bounce on every hover.
  const narrow = collapsed && !previewing;

  // Close the preview on navigation. Reset during render (React's pattern for adjusting state
  // when a prop changes) rather than in an effect, which would cost an extra commit.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setHoverOpen(false);
  }

  function clearTimer() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }
  useEffect(() => clearTimer, []);

  function scheduleHover(next: boolean, delay: number) {
    clearTimer();
    timer.current = setTimeout(() => setHoverOpen(next), delay);
  }

  function closePreview() {
    clearTimer();
    setHoverOpen(false);
    if (open) onClose();
  }

  // Mouse only: a tap on a touch screen fires pointerenter right before the click, and opening
  // the preview there would just flash it.
  function handlePointerEnter(event: PointerEvent) {
    if (collapsed && event.pointerType === "mouse") scheduleHover(true, PREVIEW_OPEN_DELAY_MS);
  }
  function handlePointerLeave(event: PointerEvent) {
    if (collapsed && event.pointerType === "mouse") scheduleHover(false, PREVIEW_CLOSE_DELAY_MS);
  }

  // Keyboard users get the labels too: tabbing into the rail opens the preview. Mouse clicks
  // also move focus, so only :focus-visible (keyboard) focus counts.
  function handleFocus(event: FocusEvent) {
    if (!collapsed) return;
    const target = event.target as HTMLElement;
    let keyboard = true;
    try {
      keyboard = target.matches(":focus-visible");
    } catch {
      // A browser without :focus-visible - treat any focus as keyboard focus.
    }
    if (keyboard) {
      clearTimer();
      setHoverOpen(true);
    }
  }
  function handleBlur(event: FocusEvent) {
    if (collapsed && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
      clearTimer();
      setHoverOpen(false);
    }
  }

  function toggleCollapsed() {
    clearTimer();
    setHoverOpen(false);
    onCollapsedChange(!collapsed);
  }

  function isActive(item: NavItem) {
    return item.matchPrefix ? pathname.startsWith(item.href) : pathname === item.href;
  }

  function renderLink(item: NavItem) {
    const active = isActive(item);
    return (
      <Link
        // The icon never moves: 8px list padding + 16px link padding puts a 24px icon's centre 36px
        // from the edge - the middle of the 72px rail - so it's centred there without re-aligning.
        // In the rail the label is screen-reader-only, so it stays the link's accessible name.
        className={`flex items-center gap-4 px-4 py-2 rounded-xl whitespace-nowrap overflow-hidden transition-colors ${
          active
            ? "bg-primary-container text-on-primary-container font-bold"
            : "text-on-surface-variant hover:bg-surface-variant duration-150"
        }`}
        href={item.href}
        data-tour={item.tourId}
        aria-current={active ? "page" : undefined}
        // Clicking an item in the preview goes to the page without expanding the menu.
        onClick={closePreview}
      >
        <Icon name={item.icon} className="shrink-0" />
        <span className={narrow ? "lg:sr-only" : ""}>{t(item.labelKey)}</span>
      </Link>
    );
  }

  const name = settings?.name ?? "Athar";

  return (
    <>
      {/* Backdrop - mobile/tablet only, and only while the drawer is open. */}
      {open && (
        <div className="fixed inset-0 bg-inverse-surface/40 z-30 lg:hidden" onClick={onClose} aria-hidden="true" />
      )}
      {/* The preview's overlay, desktop only. Always rendered so it can fade both ways. */}
      <div
        className={`hidden lg:block fixed inset-0 z-30 bg-inverse-surface/20 transition-opacity ${MOTION} ${
          previewing ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={closePreview}
        aria-hidden="true"
      />

      <nav
        id="side-nav"
        // The "hidden below lg" classes are max-lg-scoped on purpose: Tailwind's rtl variant compiles
        // to a zero-specificity :where() selector that lands after the lg show rule, so an unscoped
        // rtl hide rule overrode it at desktop widths in Arabic. Scoped to max-lg, no hide rule
        // exists at lg+ to win the tie.
        //
        // h-dvh, not h-screen: the bottom block is mt-auto in a fixed nav, and on mobile 100vh
        // ignores the URL bar, pushing it off-screen. dvh tracks the visible height.
        //
        // contain: layout keeps the width animation's reflow inside the menu (the page column
        // slides separately - see the protected layout). Not paint containment: that would clip
        // the chevron, and the brand name that extends into the top bar when collapsed.
        className={`bg-surface-container-low text-primary font-body-md text-body-md h-dvh w-64 border-e border-outline-variant flex flex-col fixed start-0 top-0 z-40 [contain:layout] transition-[width,translate,box-shadow] ${MOTION} lg:translate-x-0 ${
          narrow ? "lg:w-[72px]" : ""
        } ${previewing ? "lg:shadow-[0_8px_32px_0_rgba(0,0,0,0.24)]" : ""} ${
          open ? "translate-x-0" : "max-lg:-translate-x-full max-lg:rtl:translate-x-full"
        }`}
        onPointerLeave={handlePointerLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          if (event.key === "Escape" && previewing) closePreview();
        }}
      >
        {/* The brand. Expanded: a large logo with the name and tagline beside it. Collapsed: the
            logo shrinks into the rail's top cell and the name stays on the same line, now in the
            top bar's row (TopBar reserves the space), while the tagline fades out. One element
            moving, not two copies swapping.
            Below lg (the drawer, which never collapses) the text is laid out normally instead of
            positioned, so the header grows to fit a tagline that wraps in the narrow drawer
            rather than spilling into the menu below. */}
        <div
          className={`relative shrink-0 border-b border-outline-variant max-lg:flex max-lg:items-center max-lg:min-h-[104px] max-lg:py-6 max-lg:ps-[92px] max-lg:pe-12 lg:transition-[height] ${MOTION} ${
            collapsed ? "lg:h-16" : "lg:h-[104px]"
          }`}
        >
          <div
            className={`absolute start-6 top-6 size-14 transition-all ${MOTION} ${
              collapsed ? "lg:start-[18px] lg:top-3.5 lg:size-9" : ""
            }`}
          >
            {settings?.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- external backend URL, not a local asset next/image can optimize.
              <img src={apiUrl(settings.logo_url)} alt={name} className="size-full rounded-lg object-contain" />
            ) : (
              <BrandMark className="size-full" />
            )}
            {/* Collapsed: the logo is the expand button - a fixed spot that never moves (the
                preview doesn't open from here), showing a "panel open" icon on hover/focus. */}
            {collapsed && (
              <Tooltip content={t("expandMenu")} side="bottom">
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  aria-label={t("expandMenu")}
                  aria-expanded={false}
                  aria-controls="side-nav"
                  className="hidden lg:flex absolute inset-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface opacity-0 hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 cursor-pointer"
                >
                  <Icon name="left_panel_open" size={20} />
                </button>
              </Tooltip>
            )}
          </div>
          <div
            // Collapsed, the name is drawn over the top bar: pointer-events-none so hovering it
            // doesn't count as hovering the menu.
            className={`lg:absolute lg:start-[92px] lg:top-1/2 lg:-translate-y-1/2 min-w-0 lg:w-[148px] transition-[margin] ${MOTION} ${
              collapsed ? "lg:pointer-events-none" : "lg:-mt-2"
            }`}
          >
            <span className="block truncate font-headline-md text-headline-md font-bold text-primary">{name}</span>
            <span
              className={`block lg:absolute lg:top-full lg:start-0 w-full font-label-caps text-label-caps text-on-surface-variant transition-opacity ${MOTION} ${
                collapsed ? "lg:opacity-0" : ""
              }`}
            >
              {t("tagline")}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={modalT("close")}
            className="lg:hidden absolute end-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Collapse: a chevron on the expanded menu's edge, level with the line under the brand.
            Collapsed, the logo above is the expand button instead, so neither control ever moves
            out from under the pointer. */}
        {!collapsed && (
          <Tooltip content={t("collapseMenu")} side="bottom">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={t("collapseMenu")}
              aria-expanded
              aria-controls="side-nav"
              className="hidden lg:flex absolute -end-3 top-[92px] z-10 size-6 items-center justify-center rounded-full border border-outline-variant bg-surface text-on-surface-variant shadow-sm hover:text-primary hover:border-primary transition-colors"
            >
              <Icon name="chevron_right" size={16} className="rotate-180" />
            </button>
          </Tooltip>
        )}

        {/* Only the items open the preview - not the brand (whose name sits over the top bar when
            collapsed) or the expand button. Leaving the whole menu closes it. */}
        <div
          // No scrollbar in the rail (it still scrolls): one would take ~8px from the 72px rail and
          // knock the icons visibly off-centre in their highlight.
          className={`flex-1 overflow-y-auto overflow-x-hidden py-4 px-2 space-y-1 ${
            narrow ? "lg:[scrollbar-width:none]" : ""
          }`}
          onPointerEnter={handlePointerEnter}
        >
          {NAV_ITEMS.map((item) => (
            <Can key={item.href} permission={item.permission}>
              <>
                {item.separatorBefore && <div className="h-px bg-outline-variant my-2 mx-2" aria-hidden="true" />}
                {renderLink(item)}
              </>
            </Can>
          ))}
        </div>

        <div className="mt-auto p-2 border-t border-outline-variant space-y-1" onPointerEnter={handlePointerEnter}>
          {BOTTOM_ITEMS.filter((item) => !item.superuserOnly || user?.is_superuser).map((item) => (
            <Fragment key={item.href}>{renderLink(item)}</Fragment>
          ))}
        </div>
      </nav>
    </>
  );
}
