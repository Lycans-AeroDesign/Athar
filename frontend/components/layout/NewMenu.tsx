"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Menu } from "@/components/ui/Menu";
import { useRouter } from "@/i18n/navigation";
import { useCreateCommands } from "@/lib/commands";

/** The top bar's "New" button: everything the viewer may create, from any page. */
export function NewMenu() {
  const t = useTranslations("topbar");
  const router = useRouter();
  const commands = useCreateCommands();
  if (commands.length === 0) return null;

  return (
    <Menu
      trigger={
        <Button aria-label={t("new")} className="h-9 max-sm:!px-2.5 shrink-0">
          <Icon name="add" size={18} />
          <span className="max-sm:hidden">{t("new")}</span>
        </Button>
      }
      items={commands.map(({ label, icon, href }) => ({ label, icon, onSelect: () => router.push(href) }))}
    />
  );
}
