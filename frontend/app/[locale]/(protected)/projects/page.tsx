"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Can } from "@/components/auth/Can";
import { PROJECT_CARD_GRID, ProjectCard, ProjectCardGridSkeleton } from "@/components/engineering/ProjectCard";
import { Button } from "@/components/ui/Button";
import { Combobox } from "@/components/ui/Combobox";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, FilterField, FilterSearch, NoMatches } from "@/components/ui/FilterBar";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { Link } from "@/i18n/navigation";
import { getProjects } from "@/lib/api/engineering";
import type { ProjectCard as ProjectCardData, ProjectStatus } from "@/lib/api/types";
import { useEngineeringListFiltersEnabled } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";
import { PROJECT_STATUS_ICONS } from "@/lib/optionIcons";
import { useListFilters } from "@/lib/useListFilters";

const STATUS_VALUES: ProjectStatus[] = ["ACTIVE", "ON_HOLD", "COMPLETED"];

const FILTERS = { status: STATUS_VALUES };

export default function ProjectsPage() {
  const t = useTranslations("engineering.project");
  const statusT = useTranslations("engineering.projectStatus");
  const filtersEnabled = useEngineeringListFiltersEnabled();
  const { values, query, page, searchInput, setSearchInput, setValue, setPage, isFiltered, clearFilters } =
    useListFilters(FILTERS);
  const statusFilter = values.status as ProjectStatus | null;

  // Keyed by the filter+page combination it was fetched for, rather than
  // reset with a plain setProjects(null) at the top of the effect below - see
  // knowledge/page.tsx's status-filter effect for why (that pattern runs
  // setState synchronously in the effect body, which React's lint rule flags).
  const filterKey = `${statusFilter ?? ""}:${query}:${page}`;
  const [result, setResult] = useState<{
    key: string;
    projects: ProjectCardData[];
    hasNext: boolean;
    count: number;
  } | null>(null);
  const projects = result?.key === filterKey ? result.projects : null;
  // Same keyed-by-filterKey pattern as `result` above, so a stale error from
  // a previous filter combination doesn't linger once you change filters -
  // whichever of result/errorResult actually matches the current filterKey wins.
  const [errorResult, setErrorResult] = useState<{ key: string; message: string } | null>(null);
  const error = errorResult?.key === filterKey ? errorResult.message : null;

  useEffect(() => {
    let active = true;
    getProjects({ status: statusFilter ?? undefined, q: query || undefined, page }).then(
      (data) => {
        if (active)
          setResult({ key: filterKey, projects: data.results, hasNext: data.next !== null, count: data.count });
      },
      (err) => {
        if (active) setErrorResult({ key: filterKey, message: errorMessage(err) });
      },
    );
    return () => {
      active = false;
    };
  }, [statusFilter, query, page, filterKey]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("listTitle")}
        description={t("listDescription")}
        actions={
          <Can permission="project.create">
            <Link href="/projects/new">
              <Button>
                <Icon name="add" size={18} />
                {t("newButton")}
              </Button>
            </Link>
          </Can>
        }
      />

      <FilterBar onClear={isFiltered ? clearFilters : undefined}>
        {filtersEnabled && <FilterSearch value={searchInput} onChange={setSearchInput} />}
        <FilterField>
          <Combobox
            placeholder={statusT("all")}
            options={[
              { value: "", label: statusT("all") },
              ...STATUS_VALUES.map((value) => ({ value, label: statusT(value), ...PROJECT_STATUS_ICONS[value] })),
            ]}
            value={statusFilter ?? ""}
            onChange={(value) => setValue("status", value || null)}
          />
        </FilterField>
      </FilterBar>

      {error ? (
        <p className="font-body-md text-body-md text-error" role="alert">
          {error}
        </p>
      ) : projects === null ? (
        <ProjectCardGridSkeleton />
      ) : projects.length === 0 && isFiltered ? (
        <NoMatches onClear={clearFilters} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon="architecture"
          message={t("emptyState")}
          action={
            <Can permission="project.create">
              <Link href="/projects/new">
                <Button>
                  <Icon name="add" size={18} />
                  {t("newButton")}
                </Button>
              </Link>
            </Can>
          }
        />
      ) : (
        <div className={PROJECT_CARD_GRID}>
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}

      {projects && projects.length > 0 && (
        <Pagination
          page={page}
          hasNext={result?.hasNext ?? false}
          hasPrevious={page > 1}
          onPageChange={setPage}
          totalCount={result?.count}
        />
      )}
    </div>
  );
}
