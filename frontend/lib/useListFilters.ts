import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { usePathname } from "@/i18n/navigation";

import { applyListFilterChanges, parseListFilters, rememberListSearch, type ListFilterSpec } from "./listFilters";

const SEARCH_DEBOUNCE_MS = 300;

// replaceState, not router.replace: Next keeps useSearchParams in sync with it, with no server
// round trip and no history entry per keystroke.
function writeUrl(changes: Record<string, string | null>) {
  const search = applyListFilterChanges(window.location.search, changes);
  if (search !== window.location.search) {
    window.history.replaceState(null, "", window.location.pathname + search + window.location.hash);
  }
}

/** A list page's filters, search text and page number, kept in the URL so going back restores them
 * and a filtered view can be shared. `spec` must be a module-level constant. */
export function useListFilters<S extends ListFilterSpec>(spec: S) {
  const params = useSearchParams();
  const pathname = usePathname();
  const { values, query, page } = parseListFilters(params, spec);

  const [searchInput, setSearchInput] = useState(query);
  // The search box is ahead of the URL while typing, so only a query that changed from the outside
  // (back/forward, clicking the section in the menu) overwrites what's in it.
  const [seenQuery, setSeenQuery] = useState(query);
  const [writtenQuery, setWrittenQuery] = useState(query);
  if (query !== seenQuery) {
    setSeenQuery(query);
    if (query !== writtenQuery) {
      setWrittenQuery(query);
      setSearchInput(query);
    }
  }

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === query) return;
    const handle = setTimeout(() => {
      setWrittenQuery(trimmed);
      writeUrl({ q: trimmed });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [searchInput, query]);

  const search = params.toString();
  useEffect(() => {
    rememberListSearch(pathname, search ? `?${search}` : "");
  }, [pathname, search]);

  const isFiltered =
    query !== "" || Object.entries(values).some(([name, value]) => name !== "ordering" && value !== null);

  function clearFilters() {
    setSearchInput("");
    setWrittenQuery("");
    const cleared: Record<string, string | null> = { q: null };
    for (const name of Object.keys(spec)) if (name !== "ordering") cleared[name] = null;
    writeUrl(cleared);
  }

  return {
    values,
    query,
    page,
    searchInput,
    setSearchInput,
    setValue: (name: keyof S & string, value: string | null) => writeUrl({ [name]: value }),
    setPage: (next: number) => writeUrl({ page: next > 1 ? String(next) : null }),
    /** Any filter or search text is narrowing the list (sorting doesn't count). */
    isFiltered,
    clearFilters,
  };
}
