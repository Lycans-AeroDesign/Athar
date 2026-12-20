"use client";

import { useTranslations } from "next-intl";
import { Fragment, useEffect, useRef, useState, type FocusEvent, type PointerEvent } from "react";

import { BrandMark } from "@/components/ui/BrandMark";
import { Icon } from "@/components/ui/Icon";
import { Tooltip } from "@/components/ui/Tooltip";
import { Link, usePathname } from "@/i18n/navigation";
import { apiUrl } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useOrganization } from "@/lib/organization/OrganizationProvider";

import { BOTTOM_ITEMS, NAV_GROUPS, type NavItem } from "./navItems";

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

  // A group whose sections are all off-limits to this user goes away with its heading.
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || user?.permissions.includes(item.permission)),
  })).filter((group) => group.items.length > 0);

  const name = settings?.name ?? "Athar";
  const toggleLabel = t(collapsed ? "expandMenu" : "collapseMenu");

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
        className={`bg-surface text-primary font-body-md text-body-md h-dvh w-64 border-e border-outline-variant flex flex-col fixed start-0 top-0 z-40 [contain:layout] transition-[width,translate,box-shadow] ${MOTION} lg:translate-x-0 ${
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
            {/* A shortcut for the mouse only: the arrow on the edge is the real, visible control. */}
            {collapsed && (
              <div
                className="hidden lg:block absolute inset-0 cursor-pointer"
                onClick={toggleCollapsed}
                aria-hidden="true"
              />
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

        {/* Collapse/expand: one arrow on the menu's edge, level with the line under the brand. Both
            positions are measured from the start edge, so when hovering the rail opens the preview
            the arrow stays on the rail's edge instead of moving out from under the pointer. */}
        <Tooltip content={toggleLabel} side="bottom">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            aria-controls="side-nav"
            className={`hidden lg:flex absolute z-10 size-6 items-center justify-center rounded-full border border-outline-variant bg-surface text-on-surface-variant shadow-sm hover:text-primary hover:border-primary transition-all ${MOTION} ${
              collapsed ? "start-[60px] top-[52px]" : "start-[244px] top-[92px]"
            }`}
          >
            <Icon name="chevron_right" size={16} className={collapsed ? "" : "rotate-180"} />
          </button>
        </Tooltip>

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
          {visibleGroups.map(({ labelKey, items }) => (
            <div
              key={labelKey ?? "main"}
              role={labelKey ? "group" : undefined}
              aria-label={labelKey && t(labelKey)}
              className="space-y-1"
            >
              {labelKey && (
                // One height in both states (a divider stands in for the heading in the rail), so
                // the icons below stay put when the menu opens over the page.
                <div aria-hidden="true" className="relative flex h-8 items-end px-4 pb-1">
                  <span
                    className={`font-label-caps text-label-caps text-on-surface-variant whitespace-nowrap ${narrow ? "lg:hidden" : ""}`}
                  >
                    {t(labelKey)}
                  </span>
                  {narrow && <span className="hidden lg:block absolute inset-x-2 top-1/2 h-px bg-outline-variant" />}
                </div>
              )}
              {items.map((item) => (
                <Fragment key={item.href}>{renderLink(item)}</Fragment>
              ))}
            </div>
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
