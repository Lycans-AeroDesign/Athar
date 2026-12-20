"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Can } from "@/components/auth/Can";
import { FAILURES_TABLE_COLUMNS } from "@/components/engineering/EngineeringSkeletons";
import { FailuresTable } from "@/components/engineering/FailuresTable";
import { Button } from "@/components/ui/Button";
import { Combobox } from "@/components/ui/Combobox";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, FilterField, FilterSearch, NoMatches } from "@/components/ui/FilterBar";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Link } from "@/i18n/navigation";
import { getFailures, type FailureOrdering } from "@/lib/api/engineering";
import type { FailureSeverity, FailureStatus, FailureSummary } from "@/lib/api/types";
import { useEngineeringListFiltersEnabled } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";
import { FAILURE_SEVERITY_ICONS, FAILURE_STATUS_ICONS } from "@/lib/optionIcons";
import { useListFilters } from "@/lib/useListFilters";

const SEVERITY_VALUES: FailureSeverity[] = ["LOW", "MEDIUM", "HIGH"];
const STATUS_VALUES: FailureStatus[] = ["UNDER_INVESTIGATION", "RESOLVED"];

const FILTERS = { severity: SEVERITY_VALUES, status: STATUS_VALUES, ordering: null };

export default function FailuresPage() {
  const t = useTranslations("engineering.failure");
  const severityT = useTranslations("engineering.failureSeverity");
  const statusT = useTranslations("engineering.failureStatus");

  const filtersEnabled = useEngineeringListFiltersEnabled();
  const { values, query, page, searchInput, setSearchInput, setValue, setPage, isFiltered, clearFilters } =
    useListFilters(FILTERS);
  const severityFilter = values.severity as FailureSeverity | null;
  const statusFilter = values.status as FailureStatus | null;
  const ordering = (values.ordering ?? undefined) as FailureOrdering | undefined;

  // Keyed by the filter+page combination it was fetched for - see projects/page.tsx's
  // matching comment for why this avoids a plain setFailures(null) reset.
  const filterKey = `${severityFilter ?? ""}:${statusFilter ?? ""}:${query}:${page}:${ordering ?? ""}`;
  const [result, setResult] = useState<{
    key: string;
    failures: FailureSummary[];
    hasNext: boolean;
    count: number;
  } | null>(null);
  const failures = result?.key === filterKey ? result.failures : null;
  // Same keyed-by-filterKey pattern as `result` above, so a stale error from
  // a previous filter combination doesn't linger once you change filters.
  const [errorResult, setErrorResult] = useState<{ key: string; message: string } | null>(null);
  const error = errorResult?.key === filterKey ? errorResult.message : null;

  useEffect(() => {
    let active = true;
    getFailures({
      severity: severityFilter ?? undefined,
      status: statusFilter ?? undefined,
      q: query || undefined,
      page,
      ordering,
    }).then(
      (data) => {
        if (active)
          setResult({ key: filterKey, failures: data.results, hasNext: data.next !== null, count: data.count });
      },
      (err) => {
        if (active) setErrorResult({ key: filterKey, message: errorMessage(err) });
      },
    );
    return () => {
      active = false;
    };
  }, [severityFilter, statusFilter, query, page, filterKey, ordering]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("listTitle")}
        description={t("listDescription")}
        actions={
          <Can permission="failure.create">
            <Link href="/failures/new">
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
            placeholder={severityT("all")}
            options={[
              { value: "", label: severityT("all") },
              ...SEVERITY_VALUES.map((value) => ({
                value,
                label: severityT(value),
                ...FAILURE_SEVERITY_ICONS[value],
              })),
            ]}
            value={severityFilter ?? ""}
            onChange={(value) => setValue("severity", value || null)}
          />
        </FilterField>
        <FilterField>
          <Combobox
            placeholder={statusT("all")}
            options={[
              { value: "", label: statusT("all") },
              ...STATUS_VALUES.map((value) => ({ value, label: statusT(value), ...FAILURE_STATUS_ICONS[value] })),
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
      ) : failures === null ? (
        <TableSkeleton rows={6} columns={FAILURES_TABLE_COLUMNS} />
      ) : failures.length === 0 && isFiltered ? (
        <NoMatches onClear={clearFilters} />
      ) : failures.length === 0 ? (
        <EmptyState
          icon="report_problem"
          message={t("emptyState")}
          action={
            <Can permission="failure.create">
              <Link href="/failures/new">
                <Button>
                  <Icon name="add" size={18} />
                  {t("newButton")}
                </Button>
              </Link>
            </Can>
          }
        />
      ) : (
        <FailuresTable
          failures={failures}
          ordering={ordering}
          onOrderingChange={(value) => setValue("ordering", value)}
        />
      )}

      {failures && failures.length > 0 && (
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
