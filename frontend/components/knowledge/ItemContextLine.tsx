"use client";

import { useTranslations } from "next-intl";

import { Icon } from "@/components/ui/Icon";
import { Tooltip } from "@/components/ui/Tooltip";
import type { CategoryRef, CollectionMembership } from "@/lib/api/types";

interface ItemContextLineProps {
  category?: Pick<CategoryRef, "name"> | null;
  collections?: CollectionMembership[];
  className?: string;
}

/** One quiet line under a title in lists and search results: the category the item is filed
 * under and the series/collections it's part of, so it's recognisable without opening it.
 * Plain text, not links - it usually sits inside a card that is itself one link. (A detail
 * page uses CategoryBadge and CollectionMembershipLine instead.) */
export function ItemContextLine({ category, collections = [], className = "" }: ItemContextLineProps) {
  const t = useTranslations("knowledge.itemContext");
  if (!category && collections.length === 0) return null;

  return (
    // A span (styled as a flex row), so it's valid inside a button too - the top-bar search's options.
    <span
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 font-body-sm text-body-sm text-on-surface-variant ${className}`}
    >
      {category && (
        <Tooltip content={t("category")}>
          <span className="inline-flex items-center gap-1 min-w-0">
            <Icon name="folder" size={14} className="shrink-0" />
            <span className="sr-only">{t("category")}: </span>
            <span className="truncate max-w-[200px]">{category.name}</span>
          </span>
        </Tooltip>
      )}
      {collections.map((collection) => {
        const label = collection.mode === "SERIES" ? t("series") : t("collection");
        return (
          <Tooltip key={collection.id} content={label}>
            <span className="inline-flex items-center gap-1 min-w-0">
              <Icon
                name={collection.mode === "SERIES" ? "format_list_numbered" : "folder_open"}
                size={14}
                className="shrink-0 text-primary"
              />
              <span className="sr-only">{label}: </span>
              <span className="truncate max-w-[220px]">{collection.title}</span>
            </span>
          </Tooltip>
        );
      })}
    </span>
  );
}
