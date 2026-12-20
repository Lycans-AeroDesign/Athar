"use client";

import { useTranslations } from "next-intl";

import { BookmarksPanel } from "@/components/knowledge/BookmarksPanel";
import { PageHeader } from "@/components/ui/PageHeader";

export default function BookmarksPage() {
  const t = useTranslations("bookmarksPage");

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />

      <BookmarksPanel />
    </div>
  );
}
