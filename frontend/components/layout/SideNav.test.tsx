import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { SideNav } from "./SideNav";

// next-intl's locale-aware Link pulls in next/navigation, which only resolves inside a real Next
// build - a plain anchor stands in for it (same approach as components/ui/Markdown.test.tsx).
let mockPathname = "/";
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  usePathname: () => mockPathname,
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/components/ui/Tooltip", () => ({ Tooltip: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/lib/api/client", () => ({ apiUrl: (path: string) => path }));
let mockPermissions: string[] = [];
vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { is_superuser: false, permissions: mockPermissions } }),
}));
vi.mock("@/lib/organization/OrganizationProvider", () => ({
  useOrganization: () => ({ settings: { name: "Athar", logo_url: null } }),
}));

// jsdom has no PointerEvent, so React's onPointerEnter/Leave (built from pointerover/pointerout)
// would never see a pointerType.
beforeAll(() => {
  if (!("PointerEvent" in window)) {
    class PointerEventPolyfill extends MouseEvent {
      pointerType: string;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerType = init.pointerType ?? "mouse";
      }
    }
    Object.assign(window, { PointerEvent: PointerEventPolyfill });
  }
});

function renderNav(props: Partial<Parameters<typeof SideNav>[0]> = {}) {
  const onCollapsedChange = vi.fn();
  const onClose = vi.fn();
  const utils = render(
    <SideNav open={false} onClose={onClose} collapsed onCollapsedChange={onCollapsedChange} {...props} />,
  );
  return { ...utils, onCollapsedChange, onClose, nav: screen.getByRole("navigation") };
}

const isRail = (nav: HTMLElement) => nav.className.includes("lg:w-[72px]");

describe("SideNav (collapsible)", () => {
  beforeEach(() => {
    mockPathname = "/";
    mockPermissions = ["sop.read", "failure.read", "training.read"];
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("keeps every item reachable by name and the bottom group apart when collapsed", () => {
    const { nav } = renderNav();
    expect(isRail(nav)).toBe(true);
    for (const name of ["dashboard", "knowledge", "bookmarks", "settings", "help"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "settings" }).closest(".mt-auto")).not.toBeNull();
    expect(screen.queryByRole("link", { name: "platform" })).toBeNull();
  });

  it("groups the sections and drops a group the user can't see anything in", () => {
    mockPermissions = ["failure.read"];
    renderNav({ collapsed: false });
    const engineering = screen.getByRole("group", { name: "groupEngineering" });
    expect(engineering).toContainElement(screen.getByRole("link", { name: "failures" }));
    expect(screen.queryByRole("link", { name: "projects" })).toBeNull();
    expect(screen.queryByRole("group", { name: "groupLearning" })).toBeNull();
  });

  it("toggles with the chevron and labels it for the next action", () => {
    const collapsed = renderNav();
    const expand = screen.getByRole("button", { name: "expandMenu" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expand);
    expect(collapsed.onCollapsedChange).toHaveBeenCalledWith(false);
    collapsed.unmount();

    const expanded = renderNav({ collapsed: false });
    expect(isRail(expanded.nav)).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "collapseMenu" }));
    expect(expanded.onCollapsedChange).toHaveBeenCalledWith(true);
  });

  it("previews the full menu after a short hover and closes it after leaving", () => {
    const { nav } = renderNav();
    fireEvent.pointerOver(screen.getByRole("link", { name: "dashboard" }), { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(100));
    expect(isRail(nav)).toBe(true); // not yet - a pointer just passing over doesn't open it

    act(() => vi.advanceTimersByTime(60));
    expect(isRail(nav)).toBe(false);
    expect(nav.className).toContain("lg:shadow-");

    fireEvent.pointerOut(nav, { pointerType: "mouse", relatedTarget: document.body });
    act(() => vi.advanceTimersByTime(250));
    expect(isRail(nav)).toBe(true);
  });

  it("doesn't preview on touch", () => {
    const { nav } = renderNav();
    fireEvent.pointerOver(screen.getByRole("link", { name: "dashboard" }), { pointerType: "touch" });
    act(() => vi.advanceTimersByTime(500));
    expect(isRail(nav)).toBe(true);
  });

  it("clicking an item in the preview navigates without expanding the menu", () => {
    const { nav, onCollapsedChange } = renderNav();
    fireEvent.pointerOver(screen.getByRole("link", { name: "dashboard" }), { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(200));
    expect(isRail(nav)).toBe(false);

    fireEvent.click(screen.getByRole("link", { name: "knowledge" }));
    expect(isRail(nav)).toBe(true);
    expect(onCollapsedChange).not.toHaveBeenCalled();
  });

  it("closes the preview on Escape", () => {
    const { nav } = renderNav();
    fireEvent.pointerOver(screen.getByRole("link", { name: "dashboard" }), { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(200));
    fireEvent.keyDown(nav, { key: "Escape" });
    expect(isRail(nav)).toBe(true);
  });

  it("doesn't open the preview from the brand (its name sits over the top bar)", () => {
    const { nav } = renderNav();
    fireEvent.pointerOver(screen.getByText("Athar"), { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(500));
    expect(isRail(nav)).toBe(true);
  });

  it("collapsed: the edge arrow is the one expand button, and the logo works as a shortcut", () => {
    const { nav, onCollapsedChange } = renderNav();
    expect(screen.getAllByRole("button", { name: "expandMenu" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "collapseMenu" })).toBeNull();
    fireEvent.click(nav.querySelector(".cursor-pointer")!);
    expect(onCollapsedChange).toHaveBeenCalledWith(false);
  });

  it("shows the preview while the product tour has the menu open", () => {
    const { nav } = renderNav({ open: true });
    expect(isRail(nav)).toBe(false);
  });
});
