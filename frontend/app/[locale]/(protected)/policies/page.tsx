"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { LoadError } from "@/components/ui/LoadError";
import { Markdown } from "@/components/ui/Markdown";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkeletonRegion, SkeletonText } from "@/components/ui/Skeleton";
import { getCurrentPolicies, type CurrentPolicy } from "@/lib/api/policies";
import { formatDateTime } from "@/lib/datetime";
import { errorMessage } from "@/lib/errors";

// Read-only view of the currently published policies (the ones every member
// has accepted to get past PolicyGate), linked from the account menu.
export default function PoliciesPage() {
  const t = useTranslations("policies");
  const [policies, setPolicies] = useState<CurrentPolicy[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    getCurrentPolicies().then(setPolicies, (err) => setLoadError(errorMessage(err)));
  }, [attempt]);

  return (
    <section className="max-w-3xl nav-min:max-w-[1100px] space-y-8">
      <PageHeader title={t("pageTitle")} />
      {loadError ? (
        <LoadError
          message={loadError}
          onRetry={() => {
            setLoadError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : !policies ? (
        <SkeletonRegion className="space-y-8">
          {[0, 1].map((index) => (
            <div key={index} className="bg-surface rounded-xl border border-outline-variant p-6 space-y-4">
              <div>
                <SkeletonText variant="headline-md" width="w-48" />
                <SkeletonText variant="label-caps" width="w-40" />
              </div>
              <SkeletonText lines={6} width="w-full" lastWidth="w-1/2" />
            </div>
          ))}
        </SkeletonRegion>
      ) : policies.length === 0 ? (
        <p className="font-body-md text-body-md text-on-surface-variant">{t("noneYet")}</p>
      ) : (
        policies.map((policy) => (
          <article key={policy.id} className="bg-surface rounded-xl border border-outline-variant p-6 space-y-4">
            <div>
              <h2 className="font-headline-md text-headline-md text-on-surface">{policy.title}</h2>
              <p className="font-label-caps text-label-caps text-on-surface-variant">
                {t("versionLine", { version: policy.version, date: formatDateTime(policy.published_at) })}
              </p>
            </div>
            <Markdown content={policy.content} />
          </article>
        ))
      )}
    </section>
  );
}
