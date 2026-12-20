import { useTranslations } from "next-intl";

import type { QuestionStatus } from "@/lib/api/types";

const STATUS_CLASSES: Record<QuestionStatus, string> = {
  OPEN: "bg-surface-variant text-on-surface-variant",
  ANSWERED: "bg-warning-container text-on-warning-container",
  SOLVED: "bg-success-container text-on-success-container",
  CLOSED: "bg-surface-variant text-on-surface-variant",
};

export function QuestionStatusPill({ status }: { status: QuestionStatus }) {
  const t = useTranslations("knowledge.questionStatus");
  const labelKey = {
    OPEN: "open",
    ANSWERED: "answered",
    SOLVED: "solved",
    CLOSED: "closed",
  }[status] as "open" | "answered" | "solved" | "closed";

  return (
    <span
      className={`inline-flex items-center font-label-caps text-label-caps rounded-full px-2.5 py-1 ${STATUS_CLASSES[status]}`}
    >
      {t(labelKey)}
    </span>
  );
}
