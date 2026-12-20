"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";

import { FAILURE_SEVERITY_CLASSES } from "@/components/engineering/statusClasses";
import { StatusPill } from "@/components/knowledge/StatusPill";
import { Icon } from "@/components/ui/Icon";
import { SkeletonRegion, SkeletonText } from "@/components/ui/Skeleton";
import { Link } from "@/i18n/navigation";
import { getFailures } from "@/lib/api/engineering";
import { getArticlePage } from "@/lib/api/knowledge";
import { getCourseProgress, listMyCourses } from "@/lib/api/training";
import type { ArticleSummary, CourseEnrollment, CourseProgress, FailureSummary } from "@/lib/api/types";
import { useHasPermission } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";

// A short list per topic - the rest is one click away on the filtered list.
const ITEMS_PER_GROUP = 3;

interface AttentionData {
  drafts: ArticleSummary[];
  draftCount: number;
  reviews: ArticleSummary[];
  reviewCount: number;
  failures: FailureSummary[];
  failureCount: number;
  courses: { enrollment: CourseEnrollment; progress: CourseProgress | null }[];
  courseCount: number;
}

interface LoadOptions {
  canWrite: boolean;
  canReview: boolean;
  canReadFailures: boolean;
  canTrain: boolean;
}

const NOTHING = { results: [], count: 0 };

/** Loads every list the viewer can act on. One failing doesn't hide the others: it comes back in
 * `errors` with its own list empty. */
async function loadAttention({ canWrite, canReview, canReadFailures, canTrain }: LoadOptions) {
  const errors: string[] = [];
  function orNothing<T, F>(request: Promise<T>, fallback: F): Promise<T | F> {
    return request.catch((err: unknown) => {
      errors.push(errorMessage(err));
      return fallback;
    });
  }
  const [rejected, drafts, reviews, failures, courses] = await Promise.all([
    canWrite
      ? orNothing(getArticlePage({ status: "REJECTED", mine: true, pageSize: ITEMS_PER_GROUP }), {
          ...NOTHING,
        } as never)
      : NOTHING,
    canWrite ? orNothing(getArticlePage({ status: "DRAFT", mine: true, pageSize: ITEMS_PER_GROUP }), NOTHING) : NOTHING,
    canReview ? orNothing(getArticlePage({ status: "IN_REVIEW", pageSize: ITEMS_PER_GROUP }), NOTHING) : NOTHING,
    canReadFailures ? orNothing(getFailures({ status: "UNDER_INVESTIGATION" }), NOTHING) : NOTHING,
    canTrain ? orNothing(listMyCourses("in_progress"), []) : [],
  ]);
  const data: AttentionData = {
    // Sent back by a reviewer comes before a draft nobody is waiting for.
    drafts: [...rejected.results, ...drafts.results].slice(0, ITEMS_PER_GROUP),
    draftCount: rejected.count + drafts.count,
    reviews: reviews.results,
    reviewCount: reviews.count,
    failures: failures.results.slice(0, ITEMS_PER_GROUP),
    failureCount: failures.count,
    courses: await Promise.all(
      courses.slice(0, ITEMS_PER_GROUP).map(async (enrollment) => ({
        enrollment,
        progress: await getCourseProgress(enrollment.course.id).catch(() => null),
      })),
    ),
    courseCount: courses.length,
  };
  return { data, error: errors[0] ?? null };
}

/** Dashboard: what's waiting for this viewer, most actionable first. */
export function AttentionPanel() {
  const t = useTranslations("dashboard");
  const severityT = useTranslations("engineering.failureSeverity");
  const canWrite = useHasPermission("article.create");
  const reviews = useHasPermission("article.review");
  const publishes = useHasPermission("article.publish");
  const canReview = reviews || publishes;
  const canReadFailures = useHasPermission("failure.read");
  const canTrain = useHasPermission("training.read");
  const [loaded, setLoaded] = useState<{ data: AttentionData; error: string | null } | null>(null);

  useEffect(() => {
    let active = true;
    loadAttention({ canWrite, canReview, canReadFailures, canTrain }).then((next) => {
      if (active) setLoaded(next);
    });
    return () => {
      active = false;
    };
  }, [canWrite, canReview, canReadFailures, canTrain]);

  const data = loaded?.data;
  const isEmpty = data && data.draftCount + data.reviewCount + data.failureCount + data.courseCount === 0;

  return (
    <section className="space-y-3">
      <h2 className="font-headline-md text-headline-md text-on-surface">{t("attentionTitle")}</h2>
      {loaded?.error && (
        <p className="font-body-md text-body-md text-error" role="alert">
          {loaded.error}
        </p>
      )}
      {!data ? (
        <SkeletonRegion className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1].map((index) => (
            <div key={index} className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4">
              <SkeletonText width="w-32" />
              <SkeletonText lines={3} className="mt-3" />
            </div>
          ))}
        </SkeletonRegion>
      ) : isEmpty ? (
        !loaded.error && (
          <p className="flex items-center gap-3 bg-surface-container-lowest border border-outline-variant rounded-xl p-4 font-body-md text-body-md text-on-surface-variant">
            <Icon name="check_circle" size={20} className="shrink-0 text-callout-tip" />
            {t("attentionEmptyState")}
          </p>
        )
      ) : (
        // A lone group takes the whole row rather than leaving half of it empty.
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start md:[&>*:only-child]:col-span-2">
          {data.reviewCount > 0 && (
            <AttentionGroup
              icon="rate_review"
              title={t("attentionReviews")}
              count={data.reviewCount}
              href="/knowledge?status=IN_REVIEW"
            >
              {data.reviews.map((article) => (
                <AttentionRow key={article.id} href={`/knowledge/articles/${article.id}`} title={article.title} />
              ))}
            </AttentionGroup>
          )}
          {data.failureCount > 0 && (
            <AttentionGroup
              icon="report_problem"
              title={t("attentionFailures")}
              count={data.failureCount}
              href="/failures?status=UNDER_INVESTIGATION"
            >
              {data.failures.map((failure) => (
                <AttentionRow key={failure.id} href={`/failures/${failure.id}`} title={failure.title}>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 font-label-caps text-label-caps ${FAILURE_SEVERITY_CLASSES[failure.severity]}`}
                  >
                    {severityT(failure.severity)}
                  </span>
                </AttentionRow>
              ))}
            </AttentionGroup>
          )}
          {data.draftCount > 0 && (
            <AttentionGroup
              icon="edit_note"
              title={t("attentionDrafts")}
              count={data.draftCount}
              href={`/knowledge?status=${data.drafts[0]?.status ?? "DRAFT"}`}
            >
              {data.drafts.map((article) => (
                <AttentionRow key={article.id} href={`/knowledge/articles/${article.id}`} title={article.title}>
                  {article.status === "REJECTED" && <StatusPill status={article.status} />}
                </AttentionRow>
              ))}
            </AttentionGroup>
          )}
          {data.courseCount > 0 && (
            <AttentionGroup
              icon="school"
              title={t("attentionTraining")}
              count={data.courseCount}
              href="/training/my-learning"
            >
              {data.courses.map(({ enrollment, progress }) => (
                <AttentionRow
                  key={enrollment.id}
                  href={
                    progress?.next_lesson_id
                      ? `/training/courses/${enrollment.course.id}/learn/${progress.next_lesson_id}`
                      : `/training/courses/${enrollment.course.id}`
                  }
                  title={enrollment.course.title}
                >
                  {progress && (
                    <span className="shrink-0 font-mono-sm text-mono-sm text-on-surface-variant">
                      {Math.round(progress.percent)}%
                    </span>
                  )}
                </AttentionRow>
              ))}
            </AttentionGroup>
          )}
        </div>
      )}
    </section>
  );
}

function AttentionGroup({
  icon,
  title,
  count,
  href,
  children,
}: {
  icon: string;
  title: string;
  count: number;
  href: string;
  children: ReactNode;
}) {
  const t = useTranslations("dashboard");
  return (
    <div className="min-w-0 bg-surface-container-lowest border border-outline-variant rounded-xl p-2">
      <div className="flex items-center gap-2 px-2 pt-2 pb-1">
        <Icon name={icon} size={18} className="shrink-0 text-on-surface-variant" />
        <h3 className="min-w-0 truncate font-body-md text-body-md font-semibold text-on-surface">{title}</h3>
        <span className="rounded-full bg-surface-container-high px-2 font-label-caps text-label-caps leading-5 text-on-surface-variant">
          {count}
        </span>
        <Link
          href={href}
          aria-label={`${t("viewAllLink")}: ${title}`}
          className="ms-auto shrink-0 font-label-caps text-label-caps text-primary hover:underline"
        >
          {t("viewAllLink")}
        </Link>
      </div>
      <ul>{children}</ul>
    </div>
  );
}

function AttentionRow({ href, title, children }: { href: string; title: string; children?: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-surface-container transition-colors"
      >
        {/* dir="auto": an English title in the Arabic UI is cut at its end, not its start. */}
        <span dir="auto" className="min-w-0 truncate font-body-md text-body-md text-on-surface">
          {title}
        </span>
        {children}
      </Link>
    </li>
  );
}
