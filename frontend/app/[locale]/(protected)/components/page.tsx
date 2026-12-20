"use client";

import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useState } from "react";

import { Can } from "@/components/auth/Can";
import { EngineeringStatusPill, StockStatusPill } from "@/components/engineering/ComponentBadges";
import { ComponentImportModal } from "@/components/engineering/ComponentImportModal";
import { ComponentPhotoCell } from "@/components/engineering/ComponentPhotoCell";
import { ComponentsTable } from "@/components/engineering/ComponentsTable";
import { ComponentCardGridSkeleton, COMPONENTS_TABLE_COLUMNS } from "@/components/engineering/EngineeringSkeletons";
import { InventorySummaryPanel } from "@/components/engineering/InventorySummaryPanel";
import { Button } from "@/components/ui/Button";
import { Combobox } from "@/components/ui/Combobox";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, FilterField, FilterSearch, NoMatches } from "@/components/ui/FilterBar";
import { Icon } from "@/components/ui/Icon";
import { Menu, type MenuEntry } from "@/components/ui/Menu";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useViewMode, ViewModeToggle } from "@/components/ui/ViewModeToggle";
import { Link } from "@/i18n/navigation";
import {
  exportComponentsCsv,
  getComponentCategories,
  getComponents,
  getInventorySummary,
  getStorageLocations,
  type ComponentOrdering,
} from "@/lib/api/engineering";
import type {
  ComponentCategory,
  ComponentStatus,
  ComponentSummary,
  InventorySummary,
  InventoryType,
  StockStatus,
  StorageLocation,
} from "@/lib/api/types";
import { useEngineeringListFiltersEnabled, useHasPermission } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";
import { INVENTORY_TYPE_VALUES, NEEDS_ORDERING_STATUSES, STOCK_STATUS_VALUES } from "@/lib/inventory";
import { COMPONENT_STATUS_ICONS, INVENTORY_TYPE_ICONS, STOCK_STATUS_ICONS } from "@/lib/optionIcons";
import { useListFilters } from "@/lib/useListFilters";

const STATUS_VALUES: ComponentStatus[] = ["CERTIFIED", "TESTING", "DEPRECATED"];

/** One stock status, or the "needs ordering" pair (Missing + On Order). */
type StockFilter = StockStatus | "NEEDS_ORDERING";

function stockStatusesFor(filter: StockFilter | null): StockStatus[] | undefined {
  if (!filter) return undefined;
  return filter === "NEEDS_ORDERING" ? NEEDS_ORDERING_STATUSES : [filter];
}

const VIEW_MODE_STORAGE_KEY = "components-view-mode";
const SUMMARY_STORAGE_KEY = "components-summary-open";

// useLayoutEffect (not useEffect) so the read-and-setState runs before paint, avoiding a
// flash of the closed summary panel, and so react-hooks/set-state-in-effect doesn't apply (same pattern as
// OrganizationProvider.tsx's useIsomorphicLayoutEffect, which falls back to useEffect during SSR).
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

// A component's location link on its detail page is /components?location=<id>.
const FILTERS = {
  category: null,
  location: null,
  inventory_type: INVENTORY_TYPE_VALUES,
  stock_status: [...STOCK_STATUS_VALUES, "NEEDS_ORDERING"],
  status: STATUS_VALUES,
  ordering: null,
};

export default function ComponentsPage() {
  const t = useTranslations("engineering.component");
  const statusT = useTranslations("engineering.componentStatus");
  const stockT = useTranslations("engineering.stockStatus");
  const inventoryTypeT = useTranslations("engineering.inventoryType");
  const commonT = useTranslations("common");

  const filtersEnabled = useEngineeringListFiltersEnabled();
  const canReadComponents = useHasPermission("component.read");
  const canCreateComponents = useHasPermission("component.create");
  const [categories, setCategories] = useState<ComponentCategory[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const { values, query, page, searchInput, setSearchInput, setValue, setPage, isFiltered, clearFilters } =
    useListFilters(FILTERS);
  const categoryFilter = values.category;
  const locationFilter = values.location;
  const inventoryTypeFilter = values.inventory_type as InventoryType | null;
  const stockFilter = values.stock_status as StockFilter | null;
  const statusFilter = values.status as ComponentStatus | null;
  const ordering = (values.ordering ?? undefined) as ComponentOrdering | undefined;
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  // Bumped after a CSV import creates at least one component, so the list
  // refetches even when the current filters/page haven't otherwise changed.
  const [refreshKey, setRefreshKey] = useState(0);
  const [viewMode, updateViewMode] = useViewMode(VIEW_MODE_STORAGE_KEY);
  const [showSummary, setShowSummary] = useState(false);

  // Read after mount, not as the initial useState value: the server render can't see localStorage.
  // (The grid/table preference is handled the same way inside useViewMode.)
  useIsomorphicLayoutEffect(() => {
    try {
      if (window.localStorage.getItem(SUMMARY_STORAGE_KEY) === "true") setShowSummary(true);
    } catch {
      // Private browsing / storage disabled - just keep the default.
    }
  }, []);

  function toggleSummary() {
    setShowSummary((open) => {
      try {
        window.localStorage.setItem(SUMMARY_STORAGE_KEY, String(!open));
      } catch {
        // The choice just won't persist.
      }
      return !open;
    });
  }

  // Keyed by the filter+page combination it was fetched for - see projects/page.tsx's
  // matching comment for why this avoids a plain setComponents(null) reset.
  // baseKey leaves out the stock filter: the summary is keyed by it, so each
  // of its stock-status cards keeps its own count while one is selected.
  const baseKey = `${categoryFilter ?? ""}:${locationFilter ?? ""}:${statusFilter ?? ""}:${inventoryTypeFilter ?? ""}:${query}:${refreshKey}`;
  const filterKey = `${baseKey}:${stockFilter ?? ""}:${page}:${ordering ?? ""}`;
  const [result, setResult] = useState<{
    key: string;
    components: ComponentSummary[];
    hasNext: boolean;
    count: number;
  } | null>(null);
  const components = result?.key === filterKey ? result.components : null;
  const [summaryResult, setSummaryResult] = useState<{ key: string; summary: InventorySummary } | null>(null);
  const summary = summaryResult?.key === baseKey ? summaryResult.summary : null;
  // listsError: the one-time mount fetches below, set at most once.
  // errorResult: keyed by filterKey like `result` above, so a stale error
  // from a previous filter combination doesn't linger once you change filters.
  const [listsError, setListsError] = useState<string | null>(null);
  const [errorResult, setErrorResult] = useState<{ key: string; message: string } | null>(null);
  const error = listsError ?? (errorResult?.key === filterKey ? errorResult.message : null);

  useEffect(() => {
    const onError = (err: unknown) => setListsError(errorMessage(err));
    getComponentCategories().then(setCategories, onError);
    getStorageLocations().then(setLocations, onError);
  }, [refreshKey]);

  useEffect(() => {
    let active = true;
    getComponents({
      category: categoryFilter ?? undefined,
      location: locationFilter ?? undefined,
      status: statusFilter ?? undefined,
      inventoryType: inventoryTypeFilter ?? undefined,
      stockStatuses: stockStatusesFor(stockFilter),
      q: query || undefined,
      page,
      ordering,
    }).then(
      (data) => {
        if (active)
          setResult({ key: filterKey, components: data.results, hasNext: data.next !== null, count: data.count });
      },
      (err) => {
        if (active) setErrorResult({ key: filterKey, message: errorMessage(err) });
      },
    );
    return () => {
      active = false;
    };
  }, [
    categoryFilter,
    locationFilter,
    statusFilter,
    inventoryTypeFilter,
    stockFilter,
    query,
    page,
    ordering,
    filterKey,
  ]);

  useEffect(() => {
    if (!showSummary) return;
    getInventorySummary({
      category: categoryFilter ?? undefined,
      location: locationFilter ?? undefined,
      status: statusFilter ?? undefined,
      inventoryType: inventoryTypeFilter ?? undefined,
      q: query || undefined,
    }).then(
      (data) => setSummaryResult({ key: baseKey, summary: data }),
      (err) => setListsError(errorMessage(err)),
    );
  }, [categoryFilter, locationFilter, statusFilter, inventoryTypeFilter, query, baseKey, showSummary]);

  // Exports whatever the current filters show, not always the whole
  // library - see backend ComponentExportView's own docstring.
  async function handleExport() {
    if (isExporting) return;
    setIsExporting(true);
    setExportError(null);
    try {
      await exportComponentsCsv({
        category: categoryFilter ?? undefined,
        location: locationFilter ?? undefined,
        status: statusFilter ?? undefined,
        inventoryType: inventoryTypeFilter ?? undefined,
        stockStatuses: stockStatusesFor(stockFilter),
        q: query || undefined,
        ordering,
      });
    } catch (err) {
      setExportError(t("exportError", { message: errorMessage(err) }));
    } finally {
      setIsExporting(false);
    }
  }

  const actionsMenuItems: MenuEntry[] = [
    ...(canReadComponents
      ? [{ label: isExporting ? commonT("working") : t("exportCsvButton"), icon: "upload", onSelect: handleExport }]
      : []),
    ...(canCreateComponents
      ? [{ label: t("importCsvButton"), icon: "download", onSelect: () => setIsImportOpen(true) }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("listTitle")}
        description={t("listDescription")}
        actions={
          <>
            <Button variant={showSummary ? "primary" : "secondary"} aria-pressed={showSummary} onClick={toggleSummary}>
              <Icon name="inventory" size={18} />
              {t("summaryButton")}
            </Button>
            {actionsMenuItems.length > 0 && (
              <Menu
                trigger={
                  <Button variant="secondary" aria-label={t("actionsMenuLabel")} className="!px-2">
                    <Icon name="more_vert" size={18} />
                  </Button>
                }
                items={actionsMenuItems}
              />
            )}
            <Can permission="component.create">
              <Link href="/components/new">
                <Button>
                  <Icon name="add" size={18} />
                  {t("newButton")}
                </Button>
              </Link>
            </Can>
          </>
        }
      />

      <FilterBar onClear={isFiltered ? clearFilters : undefined}>
        {filtersEnabled && <FilterSearch value={searchInput} onChange={setSearchInput} />}
        <FilterField className="sm:w-44">
          <Combobox
            placeholder={commonT("select")}
            options={[
              { value: "", label: inventoryTypeT("all") },
              ...INVENTORY_TYPE_VALUES.map((value) => ({
                value,
                label: inventoryTypeT(value),
                ...INVENTORY_TYPE_ICONS[value],
              })),
            ]}
            value={inventoryTypeFilter ?? ""}
            onChange={(value) => setValue("inventory_type", value || null)}
          />
        </FilterField>
        <FilterField>
          <Combobox
            placeholder={commonT("select")}
            options={[
              { value: "", label: t("allCategories") },
              ...categories.map((c) => ({ value: c.id, label: c.name })),
            ]}
            value={categoryFilter ?? ""}
            onChange={(value) => setValue("category", value || null)}
          />
        </FilterField>
        <FilterField className="sm:w-56">
          <Combobox
            placeholder={commonT("select")}
            options={[
              { value: "", label: t("allLocations") },
              ...locations.map((location) => ({ value: location.id, label: location.name, icon: "place" })),
            ]}
            value={locationFilter ?? ""}
            onChange={(value) => setValue("location", value || null)}
          />
        </FilterField>
        <FilterField className="sm:w-52">
          <Combobox
            placeholder={commonT("select")}
            options={[
              { value: "", label: stockT("all") },
              { value: "NEEDS_ORDERING", label: stockT("needsOrdering"), icon: "shopping_cart" },
              ...STOCK_STATUS_VALUES.map((value) => ({ value, label: stockT(value), ...STOCK_STATUS_ICONS[value] })),
            ]}
            value={stockFilter ?? ""}
            onChange={(value) => setValue("stock_status", value || null)}
          />
        </FilterField>
        <FilterField className="sm:w-44">
          <Combobox
            placeholder={commonT("select")}
            options={[
              { value: "", label: statusT("all") },
              ...STATUS_VALUES.map((value) => ({ value, label: statusT(value), ...COMPONENT_STATUS_ICONS[value] })),
            ]}
            value={statusFilter ?? ""}
            onChange={(value) => setValue("status", value || null)}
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

      {exportError && (
        <p className="font-body-md text-body-md text-error" role="alert">
          {exportError}
        </p>
      )}

      {showSummary && (
        <InventorySummaryPanel
          summary={summary}
          activeStatus={stockFilter && stockFilter !== "NEEDS_ORDERING" ? stockFilter : null}
          onStatusSelect={(status) => setValue("stock_status", status)}
        />
      )}

      {error ? (
        <p className="font-body-md text-body-md text-error" role="alert">
          {error}
        </p>
      ) : components === null ? (
        viewMode === "grid" ? (
          <ComponentCardGridSkeleton />
        ) : (
          <TableSkeleton rows={6} columns={COMPONENTS_TABLE_COLUMNS} />
        )
      ) : components.length === 0 && isFiltered ? (
        <NoMatches onClear={clearFilters} />
      ) : components.length === 0 ? (
        <EmptyState
          icon="settings_input_component"
          message={t("emptyState")}
          action={
            <Can permission="component.create">
              <Link href="/components/new">
                <Button>
                  <Icon name="add" size={18} />
                  {t("newButton")}
                </Button>
              </Link>
            </Can>
          }
        />
      ) : (
        // Keying by viewMode remounts this on toggle, replaying the fade-in
        // instead of an abrupt cut between the grid and table layouts.
        <div key={viewMode} className="animate-fade-in-up">
          {viewMode === "table" ? (
            <ComponentsTable
              components={components}
              ordering={ordering}
              onOrderingChange={(value) => setValue("ordering", value)}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {components.map((component) => (
                <Link
                  key={component.id}
                  href={`/components/${component.id}`}
                  className="flex flex-col bg-surface-container-lowest border border-outline-variant rounded-xl p-4 hover:shadow-[0_1px_3px_0_rgba(0,0,0,0.08)] transition-shadow"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    {component.category && (
                      <span className="font-label-caps text-label-caps text-primary truncate">
                        {component.category.name}
                      </span>
                    )}
                    <div className="flex items-center gap-1 ms-auto">
                      <StockStatusPill status={component.stock_status} />
                      <EngineeringStatusPill status={component.status} />
                    </div>
                  </div>
                  <div className="flex items-center gap-3 mb-1">
                    {component.photo && (
                      <ComponentPhotoCell photo={component.photo} alt={component.name} thumbClassName="h-10 w-10" />
                    )}
                    <h3 className="font-headline-md text-headline-md text-on-surface truncate">{component.name}</h3>
                  </div>
                  {component.location && (
                    <p className="flex items-center gap-1 font-body-md text-body-md text-on-surface-variant truncate mb-1">
                      <Icon name="place" size={14} className="shrink-0" />
                      <span className="truncate">{component.location.name}</span>
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    {component.part_number && (
                      <p className="font-mono-sm text-mono-sm text-on-surface-variant truncate">
                        {component.part_number}
                      </p>
                    )}
                    <span
                      className={`font-mono-sm text-mono-sm shrink-0 ms-auto ${
                        component.quantity_available > 0 ? "text-on-surface-variant" : "text-error"
                      }`}
                    >
                      {t("quantityInStock", { count: component.quantity_available })}
                      {component.unit && ` · ${component.unit}`}
                    </span>
                  </div>
                  {component.specifications.length > 0 && (
                    <div className="mt-auto grid grid-cols-2 gap-2 border-t border-outline-variant pt-2">
                      {component.specifications.slice(0, 2).map((row, i) => (
                        <div key={i}>
                          <div className="font-label-caps text-label-caps text-on-surface-variant truncate">
                            {row.label}
                          </div>
                          <div className="font-body-md text-body-md text-on-surface truncate">{row.value}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {components && components.length > 0 && (
        <Pagination
          page={page}
          hasNext={result?.hasNext ?? false}
          hasPrevious={page > 1}
          onPageChange={setPage}
          totalCount={result?.count}
        />
      )}

      <ComponentImportModal
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        defaultInventoryType={inventoryTypeFilter}
        onImported={() => setRefreshKey((key) => key + 1)}
      />
    </div>
  );
}
