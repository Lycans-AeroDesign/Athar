import { useTranslations } from "next-intl";

import { BOTTOM_ITEMS, NAV_GROUPS } from "@/components/layout/navItems";
import { useAuth } from "@/lib/auth/AuthProvider";

export interface Command {
  id: string;
  label: string;
  icon: string;
  href: string;
}

// Most reported-in-a-hurry first. Icons match the section each item lives in.
const CREATE_ACTIONS = [
  { key: "failure", href: "/failures/new", icon: "report_problem", permission: "failure.create" },
  { key: "article", href: "/knowledge/articles/new", icon: "menu_book", permission: "article.create" },
  { key: "question", href: "/knowledge/questions/new", icon: "forum", permission: "question.create" },
  { key: "test", href: "/tests/new", icon: "science", permission: "test.create" },
  { key: "component", href: "/components/new", icon: "settings_input_component", permission: "component.create" },
  { key: "document", href: "/documents/new", icon: "folder", permission: "document.create" },
  { key: "sop", href: "/sops/new", icon: "description", permission: "sop.create" },
  { key: "project", href: "/projects/new", icon: "architecture", permission: "project.create" },
  { key: "course", href: "/training/manage/courses/new", icon: "school", permission: "training.create" },
] as const;

/** Everything the viewer may create, for the top bar's "New" menu and the search bar. */
export function useCreateCommands(): Command[] {
  const t = useTranslations("commands");
  const { user } = useAuth();
  return CREATE_ACTIONS.filter((action) => user?.permissions.includes(action.permission)).map((action) => ({
    id: `new-${action.key}`,
    label: t(`new.${action.key}`),
    icon: action.icon,
    href: action.href,
  }));
}

/** "Go to ..." for every section the viewer can open. */
export function useNavigateCommands(): Command[] {
  const t = useTranslations("commands");
  const navT = useTranslations("nav");
  const { user } = useAuth();
  return [...NAV_GROUPS.flatMap((group) => group.items), ...BOTTOM_ITEMS]
    .filter((item) => !item.permission || user?.permissions.includes(item.permission))
    .filter((item) => !item.superuserOnly || user?.is_superuser)
    .map((item) => ({
      id: `go-${item.labelKey}`,
      label: t("goTo", { section: navT(item.labelKey) }),
      icon: item.icon,
      href: item.href,
    }));
}

/** Commands whose label contains every word typed, in any order. */
export function matchCommands(commands: readonly Command[], query: string, limit: number): Command[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return commands
    .filter((command) => {
      const label = command.label.toLocaleLowerCase();
      return words.every((word) => label.includes(word));
    })
    .slice(0, limit);
}
