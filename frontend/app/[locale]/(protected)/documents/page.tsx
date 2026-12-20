"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Can } from "@/components/auth/Can";
import { DOCUMENT_CARD_GRID, DocumentCard, DocumentCardGridSkeleton } from "@/components/engineering/DocumentCard";
import { DocumentsTable } from "@/components/engineering/DocumentsTable";
import { DOCUMENTS_TABLE_COLUMNS } from "@/components/engineering/EngineeringSkeletons";
import { Button } from "@/components/ui/Button";
import { Combobox } from "@/components/ui/Combobox";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, FilterField, FilterSearch, NoMatches } from "@/components/ui/FilterBar";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useViewMode, ViewModeToggle } from "@/components/ui/ViewModeToggle";
import { Link } from "@/i18n/navigation";
import { getDocuments, type DocumentOrdering } from "@/lib/api/documents";
import type { DocType, DocumentSource, DocumentSummary } from "@/lib/api/types";
import { useEngineeringListFiltersEnabled } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";
import { DOC_SOURCE_ICONS, DOC_TYPE_ICONS } from "@/lib/optionIcons";
import { useListFilters } from "@/lib/useListFilters";

const DOC_TYPE_VALUES: DocType[] = [
  "COMPETITION_REPORT",
  "TECHNICAL_REPORT",
  "RESEARCH_PAPER",
  "DATASHEET",
  "MANUAL",
  "REGULATION",
  "PRESENTATION",
  "TRAINING_MATERIAL",
  "REFERENCE",
  "OTHER",
];
const SOURCE_VALUES: DocumentSource[] = ["INTERNAL", "EXTERNAL"];
const VIEW_MODE_STORAGE_KEY = "documents-view-mode";

const FILTERS = { doc_type: DOC_TYPE_VALUES, source: SOURCE_VALUES, ordering: null };

export default function DocumentsPage() {
  const t = useTranslations("engineering.document");
  const docTypeT = useTranslations("engineering.documentType");
  const sourceT = useTranslations("engineering.documentSource");

  const filtersEnabled = useEngineeringListFiltersEnabled();
  const { values, query, page, searchInput, setSearchInput, setValue, setPage, isFiltered, clearFilters } =
    useListFilters(FILTERS);
  const docTypeFilter = values.doc_type as DocType | null;
  const sourceFilter = values.source as DocumentSource | null;
  const ordering = (values.ordering ?? undefined) as DocumentOrdering | undefined;
  const [viewMode, updateViewMode] = useViewMode(VIEW_MODE_STORAGE_KEY);

  // Keyed by the filter+page combination it was fetched for - see
  // failures/page.tsx's matching comment for why this avoids a plain
  // setResult(null) reset.
  const filterKey = `${docTypeFilter ?? ""}:${sourceFilter ?? ""}:${query}:${page}:${ordering ?? ""}`;
  const [result, setResult] = useState<{
    key: string;
    documents: DocumentSummary[];
    hasNext: boolean;
    count: number;
  } | null>(null);
  const documents = result?.key === filterKey ? result.documents : null;
  const [errorResult, setErrorResult] = useState<{ key: string; message: string } | null>(null);
  const error = errorResult?.key === filterKey ? errorResult.message : null;

  useEffect(() => {
    let active = true;
    getDocuments({
      doc_type: docTypeFilter ?? undefined,
      source: sourceFilter ?? undefined,
      q: query || undefined,
      page,
      ordering,
    }).then(
      (data) => {
        if (active)
          setResult({ key: filterKey, documents: data.results, hasNext: data.next !== null, count: data.count });
      },
      (err) => {
        if (active) setErrorResult({ key: filterKey, message: errorMessage(err) });
      },
    );
    return () => {
      active = false;
    };
  }, [docTypeFilter, sourceFilter, query, page, filterKey, ordering]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("listTitle")}
        description={t("listDescription")}
        actions={
          <Can permission="document.create">
            <Link href="/documents/new">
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
            placeholder={docTypeT("all")}
            options={[
              { value: "", label: docTypeT("all") },
              ...DOC_TYPE_VALUES.map((value) => ({ value, label: docTypeT(value), ...DOC_TYPE_ICONS[value] })),
            ]}
            value={docTypeFilter ?? ""}
            onChange={(value) => setValue("doc_type", value || null)}
          />
        </FilterField>
        <FilterField className="sm:w-40">
          <Combobox
            placeholder={sourceT("all")}
            options={[
              { value: "", label: sourceT("all") },
              ...SOURCE_VALUES.map((value) => ({ value, label: sourceT(value), ...DOC_SOURCE_ICONS[value] })),
            ]}
            value={sourceFilter ?? ""}
            onChange={(value) => setValue("source", value || null)}
          />
        </FilterField>
        <div className="sm:ms-auto">
          <ViewModeToggle
            value={viewMode}
            onChange={updateViewMode}
            gridLabel={t("gridViewLabel")}
            tableLabel={t("tableViewLabel")}
          />
        </div>
      </FilterBar>

      {error ? (
        <p className="font-body-md text-body-md text-error" role="alert">
          {error}
        </p>
      ) : documents === null ? (
        viewMode === "grid" ? (
          <DocumentCardGridSkeleton />
        ) : (
          <TableSkeleton rows={6} columns={DOCUMENTS_TABLE_COLUMNS} />
        )
      ) : documents.length === 0 && isFiltered ? (
        <NoMatches onClear={clearFilters} />
      ) : documents.length === 0 ? (
        <EmptyState
          icon="folder"
          message={t("emptyState")}
          action={
            <Can permission="document.create">
              <Link href="/documents/new">
                <Button>
                  <Icon name="add" size={18} />
                  {t("newButton")}
                </Button>
              </Link>
            </Can>
          }
        />
      ) : (
        // Keyed by viewMode so toggling replays the fade-in, same as the Components page.
        <div key={viewMode} className="animate-fade-in-up">
          {viewMode === "table" ? (
            <DocumentsTable
              documents={documents}
              ordering={ordering}
              onOrderingChange={(value) => setValue("ordering", value)}
            />
          ) : (
            <div className={DOCUMENT_CARD_GRID}>
              {documents.map((document) => (
                <DocumentCard key={document.id} document={document} />
              ))}
            </div>
          )}
        </div>
      )}

      {documents && documents.length > 0 && (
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
