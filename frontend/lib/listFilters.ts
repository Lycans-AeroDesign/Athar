/** Allowed values per filter; null accepts anything (ids, sort fields - the API checks those). */
export type ListFilterSpec = Record<string, readonly string[] | null>;

export interface ParsedListFilters<S extends ListFilterSpec> {
  values: { [K in keyof S]: string | null };
  query: string;
  page: number;
}

/** Reads a list page's state out of its query string, ignoring anything invalid (a hand-edited or
 * outdated link should still open the list). */
export function parseListFilters<S extends ListFilterSpec>(
  params: Pick<URLSearchParams, "get">,
  spec: S,
): ParsedListFilters<S> {
  const values = {} as { [K in keyof S]: string | null };
  for (const name of Object.keys(spec) as (keyof S & string)[]) {
    const raw = params.get(name);
    const allowed = spec[name];
    values[name] = raw && (!allowed || allowed.includes(raw)) ? raw : null;
  }
  const page = Number(params.get("page"));
  return {
    values,
    query: params.get("q")?.trim() ?? "",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** The query string after `changes`; null or "" removes a parameter. Anything but a page change
 * goes back to page 1, since the old page may not exist in the new results. */
export function applyListFilterChanges(search: string, changes: Record<string, string | null>): string {
  const params = new URLSearchParams(search);
  if (!("page" in changes)) params.delete("page");
  for (const [name, value] of Object.entries(changes)) {
    if (value) params.set(name, value);
    else params.delete(name);
  }
  const next = params.toString();
  return next ? `?${next}` : "";
}

const SAVED_PREFIX = "athar.list.";

/** Remembers (for this tab) how a list was last filtered, so "Back to ..." links can return to it. */
export function rememberListSearch(path: string, search: string): void {
  try {
    if (search) window.sessionStorage.setItem(SAVED_PREFIX + path, search);
    else window.sessionStorage.removeItem(SAVED_PREFIX + path);
  } catch {
    // Storage disabled - back links just open the unfiltered list.
  }
}

export function listHref(path: string): string {
  try {
    return path + (window.sessionStorage.getItem(SAVED_PREFIX + path) ?? "");
  } catch {
    return path;
  }
}
