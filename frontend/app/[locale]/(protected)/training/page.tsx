"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Can } from "@/components/auth/Can";
import { CourseCard, CourseCardGridSkeleton } from "@/components/training/CourseCard";
import { Button } from "@/components/ui/Button";
import { Combobox } from "@/components/ui/Combobox";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, FilterField, FilterSearch, NoMatches } from "@/components/ui/FilterBar";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Link } from "@/i18n/navigation";
import { getCourseProgress, listCourseCategories, listCourses, listMyCourses, searchCourses } from "@/lib/api/training";
import type { CourseCategory, CourseDifficulty, CourseEnrollment, CourseSummary } from "@/lib/api/types";
import { errorMessage } from "@/lib/errors";
import { DIFFICULTY_ICONS } from "@/lib/optionIcons";
import { useListFilters } from "@/lib/useListFilters";

const DIFFICULTIES: CourseDifficulty[] = ["BEGINNER", "INTERMEDIATE", "ADVANCED"];
const FILTERS = { category: null, difficulty: DIFFICULTIES };

export default function TrainingDiscoveryPage() {
  const t = useTranslations("training.discovery");
  const difficultyT = useTranslations("training.difficulty");

  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [categories, setCategories] = useState<CourseCategory[]>([]);
  const [myEnrollments, setMyEnrollments] = useState<CourseEnrollment[]>([]);
  const { values, query, searchInput, setSearchInput, setValue, isFiltered, clearFilters } = useListFilters(FILTERS);
  const categoryId = values.category;
  const difficulty = values.difficulty as CourseDifficulty | null;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onError = (err: unknown) => setError(errorMessage(err));
    listCourseCategories().then(setCategories, onError);
    listMyCourses("in_progress").then(setMyEnrollments, onError);
  }, []);

  useEffect(() => {
    // Drops a slower response for filters that have since changed.
    let active = true;
    const request = query
      ? searchCourses(query, categoryId ?? undefined, difficulty ?? undefined).then((data) => data.results)
      : listCourses({ category: categoryId ?? undefined, difficulty: difficulty ?? undefined });
    request.then(
      (data) => {
        if (active) setCourses(data);
      },
      (err) => {
        if (active) setError(errorMessage(err));
      },
    );
    return () => {
      active = false;
    };
  }, [query, categoryId, difficulty]);

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <>
            <Link href="/training/my-learning">
              <Button variant="secondary">
                <Icon name="school" size={18} />
                {t("myLearningLink")}
              </Button>
            </Link>
            <Can permission="training.manage">
              <Link href="/training/manage">
                <Button variant="secondary">
                  <Icon name="admin_panel_settings" size={18} />
                  {t("manageLink")}
                </Button>
              </Link>
            </Can>
            <Can permission="training.create">
              <Link href="/training/manage/courses/new">
                <Button>
                  <Icon name="add" size={18} />
                  {t("newCourseButton")}
                </Button>
              </Link>
            </Can>
          </>
        }
      />

      {error && (
        <p className="font-body-md text-body-md text-error" role="alert">
          {error}
        </p>
      )}

      {myEnrollments.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-headline-md text-headline-md text-on-surface">{t("continueLearningTitle")}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {myEnrollments.map((enrollment) => (
              <ContinueLearningCard key={enrollment.id} enrollment={enrollment} />
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <h2 className="font-headline-md text-headline-md text-on-surface">{t("allCoursesTitle")}</h2>
        <FilterBar onClear={isFiltered ? clearFilters : undefined}>
          <FilterSearch value={searchInput} onChange={setSearchInput} placeholder={t("searchPlaceholder")} />
          <FilterField>
            <Combobox
              placeholder={t("categoryAll")}
              options={[
                { value: "", label: t("categoryAll") },
                ...categories.map((category) => ({ value: category.id, label: category.name })),
              ]}
              value={categoryId ?? ""}
              onChange={(value) => setValue("category", value || null)}
            />
          </FilterField>
          <FilterField>
            <Combobox
              placeholder={t("difficultyAll")}
              options={[
                { value: "", label: t("difficultyAll") },
                ...DIFFICULTIES.map((value) => ({ value, label: difficultyT(value), ...DIFFICULTY_ICONS[value] })),
              ]}
              value={difficulty ?? ""}
              onChange={(value) => setValue("difficulty", value || null)}
            />
          </FilterField>
        </FilterBar>

        {courses === null ? (
          <CourseCardGridSkeleton count={6} />
        ) : courses.length === 0 && isFiltered ? (
          <NoMatches onClear={clearFilters} />
        ) : courses.length === 0 ? (
          <EmptyState
            icon="school"
            message={t("emptyState")}
            action={
              <Can permission="training.create">
                <Link href="/training/manage/courses/new">
                  <Button>
                    <Icon name="add" size={18} />
                    {t("newCourseButton")}
                  </Button>
                </Link>
              </Can>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ContinueLearningCard({ enrollment }: { enrollment: CourseEnrollment }) {
  // Progress % isn't included in the enrollment payload itself (see
  // CourseEnrollmentSerializer) - a dedicated GET .../progress/ call per
  // enrolled course keeps the shared CourseCard component simple and avoids
  // an expensive per-course aggregate on the plain courses list endpoint.
  const [percent, setPercent] = useState<number | undefined>(undefined);

  useEffect(() => {
    getCourseProgress(enrollment.course.id).then((progress) => setPercent(progress.percent));
  }, [enrollment.course.id]);

  return <CourseCard course={enrollment.course} progressPercent={percent} />;
}
