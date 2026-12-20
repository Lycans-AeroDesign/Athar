"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Can } from "@/components/auth/Can";
import { ArticleEditor } from "@/components/knowledge/ArticleEditor";
import { ProjectParam } from "@/components/knowledge/ProjectParam";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Icon } from "@/components/ui/Icon";
import { Link, useRouter } from "@/i18n/navigation";

export default function NewArticlePage() {
  const t = useTranslations("knowledge.article");
  const modalT = useTranslations("modal");
  const commonT = useTranslations("common");
  const router = useRouter();

  const [isDirty, setIsDirty] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  return (
    <div className="max-w-[800px] nav-min:max-w-[1100px] mx-auto space-y-4">
      <Link
        href="/knowledge"
        onClick={(e) => {
          if (!isDirty) return;
          e.preventDefault();
          setConfirmLeaveOpen(true);
        }}
        className="inline-flex items-center gap-1 font-label-caps text-label-caps text-on-surface-variant hover:text-on-surface transition-colors"
      >
        <Icon name="arrow_back" size={16} />
        {t("backToKnowledge")}
      </Link>
      <Can
        permission="article.create"
        fallback={<p className="font-body-md text-body-md text-on-surface-variant">{t("createPermissionRequired")}</p>}
      >
        <ProjectParam>
          {(projectId) => <ArticleEditor onDirtyChange={setIsDirty} initialProjectId={projectId} />}
        </ProjectParam>
      </Can>

      <ConfirmModal
        open={confirmLeaveOpen}
        onOpenChange={setConfirmLeaveOpen}
        title={modalT("discardTitle")}
        description={modalT("discardDescription")}
        confirmLabel={commonT("discard")}
        danger
        onConfirm={() => router.push("/knowledge")}
      />
    </div>
  );
}
