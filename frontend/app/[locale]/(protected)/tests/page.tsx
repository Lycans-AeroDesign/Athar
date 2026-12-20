"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Can } from "@/components/auth/Can";
import { TESTS_TABLE_COLUMNS } from "@/components/engineering/EngineeringSkeletons";
import { TestsTable } from "@/components/engineering/TestsTable";
import { Button } from "@/components/ui/Button";
import { Combobox } from "@/components/ui/Combobox";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, FilterField, FilterSearch, NoMatches } from "@/components/ui/FilterBar";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Link } from "@/i18n/navigation";
import { getTests, type TestOrdering } from "@/lib/api/engineering";
import type { TestPassFail, TestRunStatus, TestSummary, TestType } from "@/lib/api/types";
import { useEngineeringListFiltersEnabled } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";
import { TEST_PASS_FAIL_ICONS, TEST_STATUS_ICONS, TEST_TYPE_ICONS } from "@/lib/optionIcons";
import { useListFilters } from "@/lib/useListFilters";

const TYPE_VALUES: TestType[] = [
  "FLIGHT",
  "THRUST",
  "STRUCTURAL",
  "ELECTRICAL",
  "GROUND",
  "SOFTWARE",
  "CALIBRATION",
  "EXPERIMENT",
  "OTHER",
];
const STATUS_VALUES: TestRunStatus[] = ["PLANNED", "IN_PROGRESS", "COMPLETED"];
const PASS_FAIL_VALUES: TestPassFail[] = ["PASS", "FAIL", "PARTIAL", "NOT_APPLICABLE"];

const FILTERS = { test_type: TYPE_VALUES, status: STATUS_VALUES, pass_fail: PASS_FAIL_VALUES, ordering: null };

export default function TestsPage() {
  const t = useTranslations("engineering.test");
  const typeT = useTranslations("engineering.testType");
  const statusT = useTranslations("engineering.testStatus");
  const passFailT = useTranslations("engineering.testPassFail");

  const filtersEnabled = useEngineeringListFiltersEnabled();
  const { values, query, page, searchInput, setSearchInput, setValue, setPage, isFiltered, clearFilters } =
    useListFilters(FILTERS);
  const typeFilter = values.test_type as TestType | null;
  const statusFilter = values.status as TestRunStatus | null;
  const passFailFilter = values.pass_fail as Exclude<TestPassFail, ""> | null;
  const ordering = (values.ordering ?? undefined) as TestOrdering | undefined;

  // Keyed by the filter+page combination it was fetched for - see
  // failures/page.tsx's matching comment for why this avoids a plain
  // setResult(null) reset.
  const filterKey = `${typeFilter ?? ""}:${statusFilter ?? ""}:${passFailFilter ?? ""}:${query}:${page}:${ordering ?? ""}`;
  const [result, setResult] = useState<{ key: string; tests: TestSummary[]; hasNext: boolean; count: number } | null>(
    null,
  );
  const tests = result?.key === filterKey ? result.tests : null;
  const [errorResult, setErrorResult] = useState<{ key: string; message: string } | null>(null);
  const error = errorResult?.key === filterKey ? errorResult.message : null;

  useEffect(() => {
    let active = true;
    getTests({
      test_type: typeFilter ?? undefined,
      status: statusFilter ?? undefined,
      pass_fail: passFailFilter ?? undefined,
      q: query || undefined,
      page,
      ordering,
    }).then(
      (data) => {
        if (active) setResult({ key: filterKey, tests: data.results, hasNext: data.next !== null, count: data.count });
      },
      (err) => {
        if (active) setErrorResult({ key: filterKey, message: errorMessage(err) });
      },
    );
    return () => {
      active = false;
    };
  }, [typeFilter, statusFilter, passFailFilter, query, page, filterKey, ordering]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("listTitle")}
        description={t("listDescription")}
        actions={
          <Can permission="test.create">
            <Link href="/tests/new">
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
            placeholder={typeT("all")}
            options={[
              { value: "", label: typeT("all") },
              ...TYPE_VALUES.map((value) => ({ value, label: typeT(value), ...TEST_TYPE_ICONS[value] })),
            ]}
            value={typeFilter ?? ""}
            onChange={(value) => setValue("test_type", value || null)}
          />
        </FilterField>
        <FilterField>
          <Combobox
            placeholder={statusT("all")}
            options={[
              { value: "", label: statusT("all") },
              ...STATUS_VALUES.map((value) => ({ value, label: statusT(value), ...TEST_STATUS_ICONS[value] })),
            ]}
            value={statusFilter ?? ""}
            onChange={(value) => setValue("status", value || null)}
          />
        </FilterField>
        <FilterField>
          <Combobox
            placeholder={passFailT("all")}
            options={[
              { value: "", label: passFailT("all") },
              ...PASS_FAIL_VALUES.map((value) => ({
                value,
                label: passFailT(value),
                ...TEST_PASS_FAIL_ICONS[value],
              })),
            ]}
            value={passFailFilter ?? ""}
            onChange={(value) => setValue("pass_fail", value || null)}
          />
        </FilterField>
      </FilterBar>

      {error ? (
        <p className="font-body-md text-body-md text-error" role="alert">
          {error}
        </p>
      ) : tests === null ? (
        <TableSkeleton rows={6} columns={TESTS_TABLE_COLUMNS} />
      ) : tests.length === 0 && isFiltered ? (
        <NoMatches onClear={clearFilters} />
      ) : tests.length === 0 ? (
        <EmptyState
          icon="science"
          message={t("emptyState")}
          action={
            <Can permission="test.create">
              <Link href="/tests/new">
                <Button>
                  <Icon name="add" size={18} />
                  {t("newButton")}
                </Button>
              </Link>
            </Can>
          }
        />
      ) : (
        <TestsTable tests={tests} ordering={ordering} onOrderingChange={(value) => setValue("ordering", value)} />
      )}

      {tests && tests.length > 0 && (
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
