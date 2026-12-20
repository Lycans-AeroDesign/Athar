export interface NavItem {
  href: string;
  /** Key in the `nav` messages. */
  labelKey: string;
  icon: string;
  /** Omit for anything every authenticated user can see; set it once the backing endpoint
   * enforces a permission, so users who'd get a 403 don't see the item. */
  permission?: string;
  /** Maps to a step target in lib/onboarding/tour.ts (data-tour="<tourId>"). */
  tourId?: string;
  /** Active on every page under href, not only href itself. */
  matchPrefix?: boolean;
  superuserOnly?: boolean;
}

export interface NavGroup {
  /** Key in the `nav` messages; omit for a group with no heading. */
  labelKey?: string;
  items: readonly NavItem[];
}

// The main sections, in the order the side menu shows them (lib/onboarding/tour.ts walks them in
// the same order). The search bar's "Go to ..." actions come from this list too.
export const NAV_GROUPS: readonly NavGroup[] = [
  { items: [{ href: "/", labelKey: "dashboard", icon: "dashboard", tourId: "nav-dashboard" }] },
  {
    labelKey: "groupKnowledge",
    items: [
      { href: "/knowledge", labelKey: "knowledge", icon: "menu_book", tourId: "nav-knowledge" },
      { href: "/sops", labelKey: "sops", icon: "description", permission: "sop.read", tourId: "nav-sops" },
      {
        href: "/documents",
        labelKey: "documents",
        icon: "folder",
        permission: "document.read",
        tourId: "nav-documents",
      },
    ],
  },
  {
    labelKey: "groupEngineering",
    items: [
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
      {
        href: "/failures",
        labelKey: "failures",
        icon: "report_problem",
        permission: "failure.read",
        tourId: "nav-failures",
      },
      { href: "/tests", labelKey: "tests", icon: "science", permission: "test.read", tourId: "nav-tests" },
    ],
  },
  {
    labelKey: "groupLearning",
    items: [
      { href: "/training", labelKey: "training", icon: "school", permission: "training.read", tourId: "nav-training" },
    ],
  },
  {
    labelKey: "groupPersonal",
    items: [
      { href: "/bookmarks", labelKey: "bookmarks", icon: "bookmark", tourId: "nav-bookmarks" },
      { href: "/trash", labelKey: "trash", icon: "delete", tourId: "nav-trash" },
    ],
  },
];

// Pinned to the bottom, under their own divider, in both the expanded and the collapsed menu.
export const BOTTOM_ITEMS: readonly NavItem[] = [
  { href: "/platform", labelKey: "platform", icon: "admin_panel_settings", matchPrefix: true, superuserOnly: true },
  { href: "/settings", labelKey: "settings", icon: "settings", matchPrefix: true, tourId: "nav-settings" },
  { href: "/help", labelKey: "help", icon: "help", tourId: "nav-help" },
];
