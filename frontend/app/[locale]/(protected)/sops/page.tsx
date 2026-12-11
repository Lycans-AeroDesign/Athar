"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Can } from "@/components/auth/Can";
import { SopListSkeleton } from "@/components/engineering/EngineeringSkeletons";
import { CollectionShelf } from "@/components/knowledge/CollectionShelf";
import { ItemContextLine } from "@/components/knowledge/ItemContextLine";
import { ActiveFilterChip } from "@/components/ui/ActiveFilterChip";
import { Button } from "@/components/ui/Button";
import { Combobox } from "@/components/ui/Combobox";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { INPUT_CLASS } from "@/components/ui/inputStyles";
import { Pagination } from "@/components/ui/Pagination";
import { Link } from "@/i18n/navigation";
import { getSops } from "@/lib/api/engineering";
import { getCategories } from "@/lib/api/knowledge";
import type { Category, SopSummary } from "@/lib/api/types";
import { useEngineeringListFiltersEnabled } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";

export default function SopsPage() {
  const t = useTranslations("engineering.sop");
  const commonT = useTranslations("common");
  const filtersEnabled = useEngineeringListFiltersEnabled();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const handle = setTimeout(() => {
      setQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  // Keyed by the filter+page combination it was fetched for - see projects/page.tsx's
  // matching comment for why this avoids a plain setSops(null) reset.
  const filterKey = `${categoryFilter ?? ""}:${query}:${page}`;
  const [result, setResult] = useState<{ key: string; sops: SopSummary[]; hasNext: boolean; count: number } | null>(
    null,
  );
  const sops = result?.key === filterKey ? result.sops : null;
  // categoriesError: the one-time mount fetch below, set at most once.
  // errorResult: keyed by filterKey like `result` above, so a stale error
  // from a previous filter combination doesn't linger once you change filters.
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [errorResult, setErrorResult] = useState<{ key: string; message: string } | null>(null);
  const error = categoriesError ?? (errorResult?.key === filterKey ? errorResult.message : null);

  useEffect(() => {
    getCategories().then(setCategories, (err) => setCategoriesError(errorMessage(err)));
  }, []);

  useEffect(() => {
    let active = true;
    getSops({ category: categoryFilter ?? undefined, q: query || undefined, page }).then(
      (data) => {
        if (active) setResult({ key: filterKey, sops: data.results, hasNext: data.next !== null, count: data.count });
      },
      (err) => {
        if (active) setErrorResult({ key: filterKey, message: errorMessage(err) });
      },
    );
    return () => {
      active = false;
    };
  }, [categoryFilter, query, page, filterKey]);

  function updateCategoryFilter(value: string | null) {
    setCategoryFilter(value);
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-display text-on-surface">{t("listTitle")}</h1>
          <p className="font-body-lg text-body-lg text-on-surface-variant mt-2">{t("listDescription")}</p>
        </div>
        <div className="flex flex-wrap items-end gap-3 w-full sm:w-auto">
          {filtersEnabled && (
            <div className="w-full sm:w-56">
              <input
                className={INPUT_CLASS}
                placeholder={commonT("searchThisList")}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
          )}
          <div className="flex-1 min-w-36 sm:flex-none sm:w-48">
            <Combobox
              placeholder={t("allCategories")}
              options={[
                { value: "", label: t("allCategories") },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
              value={categoryFilter ?? ""}
              onChange={(value) => updateCategoryFilter(value || null)}
            />
          </div>
          <Can permission="sop.create">
            <Link href="/sops/new" className="w-full sm:w-auto">
              <Button className="w-full sm:w-auto">
                <Icon name="add" size={18} />
                {t("newButton")}
              </Button>
            </Link>
          </Can>
        </div>
      </div>

      {filtersEnabled && query && (
        <div className="flex items-center gap-2">
          <ActiveFilterChip
            label={query}
            onClear={() => {
              setSearchInput("");
              setQuery("");
              setPage(1);
            }}
          />
        </div>
      )}

      {!query && <CollectionShelf scope="SOP" />}

      {error ? (
        <p className="font-body-md text-body-md text-error" role="alert">
          {error}
        </p>
      ) : sops === null ? (
        <SopListSkeleton />
      ) : sops.length === 0 ? (
        <EmptyState
          icon="description"
          message={t("emptyState")}
          action={
            <Can permission="sop.create">
              <Link href="/sops/new">
                <Button>
                  <Icon name="add" size={18} />
                  {t("newButton")}
                </Button>
              </Link>
            </Can>
          }
        />
      ) : (
        <ul className="space-y-3">
          {sops.map((sop) => (
            <li key={sop.id}>
              <Link
                href={`/sops/${sop.id}`}
                className="flex items-center justify-between gap-4 bg-surface-container-low border border-outline-variant rounded-xl p-4 hover:shadow-[0_1px_3px_0_rgba(0,0,0,0.08)] transition-shadow"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon name="description" size={20} className="text-on-surface-variant shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-headline-md text-headline-md text-on-surface truncate">{sop.title}</h3>
                    <ItemContextLine
                      category={sop.category}
                      collections={sop.collection_memberships}
                      className="mt-0.5"
                    />
                  </div>
                </div>
                {sop.mandatory && (
                  <span className="shrink-0 font-label-caps text-label-caps uppercase bg-surface-container-high text-on-surface-variant px-2.5 py-1 rounded-full">
                    {t("mandatoryLabel")}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {sops && sops.length > 0 && (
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
