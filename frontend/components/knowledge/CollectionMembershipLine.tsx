"use client";

import { useTranslations } from "next-intl";

import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { CollectionContext } from "@/lib/api/types";

/** One quiet line in an article/SOP header saying which collection(s) it
 * belongs to, linking each: "Part of Wing Sizing · Phase 2 of 5". The full
 * SeriesStepper (all phases + prev/next) stays further down the page; this is
 * just the "you are here" pointer, so it's deliberately text-weight, not a card. */
export function CollectionMembershipLine({ collections }: { collections: CollectionContext[] }) {
  const t = useTranslations("knowledge.collections.stepper");

  if (collections.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-body-md text-body-md text-on-surface-variant">
      {collections.map((context) => (
        <span key={context.id} className="inline-flex items-center gap-1.5 min-w-0">
          <Icon
            name={context.mode === "SERIES" ? "format_list_numbered" : "folder_open"}
            size={14}
            className="text-primary shrink-0"
          />
          <span className="shrink-0">{t("partOf")}</span>
          <Link
            href={`/collections/${context.id}`}
            className="font-medium text-on-surface hover:text-primary hover:underline truncate max-w-[260px] transition-colors"
          >
            {context.title}
          </Link>
          {context.mode === "SERIES" && (
            <span className="shrink-0 font-mono-sm text-mono-sm">
              · {t("phase", { position: context.position, total: context.total })}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
