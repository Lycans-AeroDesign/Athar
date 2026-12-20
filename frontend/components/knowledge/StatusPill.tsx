import { useTranslations } from "next-intl";

import type { ArticleStatus } from "@/lib/api/types";

const STATUS_CLASSES: Record<ArticleStatus, string> = {
  DRAFT: "bg-surface-variant text-on-surface-variant",
  IN_REVIEW: "bg-warning-container text-on-warning-container",
  PUBLISHED: "bg-success-container text-on-success-container",
  REJECTED: "bg-error-container text-on-error-container",
  ARCHIVED: "bg-surface-variant text-on-surface-variant",
};

// Exported so anywhere else needing an ArticleStatus's display name (e.g.
// the Knowledge page's status filter) uses the exact same mapping instead
// of re-deriving it.
export const ARTICLE_STATUS_LABEL_KEYS: Record<
  ArticleStatus,
  "draft" | "inReview" | "published" | "rejected" | "archived"
> = {
  DRAFT: "draft",
  IN_REVIEW: "inReview",
  PUBLISHED: "published",
  REJECTED: "rejected",
  ARCHIVED: "archived",
};

export function StatusPill({ status }: { status: ArticleStatus }) {
  const t = useTranslations("knowledge.status");
  const labelKey = ARTICLE_STATUS_LABEL_KEYS[status];

  return (
    <span
      className={`inline-flex items-center font-label-caps text-label-caps rounded-full px-2.5 py-1 ${STATUS_CLASSES[status]}`}
    >
      {t(labelKey)}
    </span>
  );
}
