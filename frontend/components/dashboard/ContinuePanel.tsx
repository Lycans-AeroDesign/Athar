"use client";

import { useTranslations } from "next-intl";

import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { ITEM_ICON, ITEM_ROUTE_PREFIX } from "@/lib/knowledgeTypes";
import { useRecentItems } from "@/lib/useRecentItems";

const MAX_ITEMS = 6;

/** Dashboard: what the viewer opened last on this device. */
export function ContinuePanel() {
  const t = useTranslations("dashboard");
  const items = useRecentItems();

  return (
    <section className="space-y-3">
      <h2 className="font-headline-md text-headline-md text-on-surface">{t("continueTitle")}</h2>
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-2">
        {items.length === 0 ? (
          <p className="p-2 font-body-md text-body-md text-on-surface-variant">{t("continueEmptyState")}</p>
        ) : (
          <ul>
            {items.slice(0, MAX_ITEMS).map((item) => (
              <li key={`${item.type}-${item.id}`}>
                <Link
                  href={`${ITEM_ROUTE_PREFIX[item.type]}/${item.id}`}
                  className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-container transition-colors"
                >
                  <Icon name={ITEM_ICON[item.type]} size={18} className="shrink-0 text-on-surface-variant" />
                  <span dir="auto" className="min-w-0 truncate font-body-md text-body-md text-on-surface">
                    {item.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
