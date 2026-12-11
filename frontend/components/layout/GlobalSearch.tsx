"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { ItemContextLine } from "@/components/knowledge/ItemContextLine";
import { Icon } from "@/components/ui/Icon";
import { Menu } from "@/components/ui/Menu";
import { usePathname, useRouter } from "@/i18n/navigation";
import { quickSearch } from "@/lib/api/knowledge";
import type { RelatableType, SearchResult } from "@/lib/api/types";
import { useEngineeringListFiltersEnabled } from "@/lib/auth/permissions";
import { RELATABLE_ICON, RELATABLE_ROUTE_PREFIX } from "@/lib/knowledgeTypes";

type Scope = "all" | RelatableType;

// Every relatable type SearchView actually searches - kept in sync with
// knowledge/search/page.tsx's CONTENT_TYPES so the scope menu here covers
// the same types that page's filter list does.
const CONTENT_TYPES: RelatableType[] = [
  "article",
  "question",
  "project",
  "component",
  "failure",
  "sop",
  "test",
  "document",
];

const SCOPE_LABEL_KEYS: Record<Scope, string> = {
  all: "searchScopeAll",
  article: "searchScopeArticles",
  question: "searchScopeQuestions",
  project: "searchScopeProjects",
  component: "searchScopeComponents",
  failure: "searchScopeFailures",
  sop: "searchScopeSops",
  test: "searchScopeTests",
  document: "searchScopeDocuments",
};

// Pathname prefix -> the scope that page's own content lives under, so the
// bar auto-narrows to match wherever you already are (a search typed while
// looking at Failures has no reason to default to hunting through SOPs).
// `/knowledge/search` itself is deliberately excluded - that page manages
// its own scope from the URL, not from wherever you were before landing on it.
const SCOPE_BY_PATH_PREFIX: [prefix: string, scope: RelatableType][] = [
  ["/knowledge/articles", "article"],
  ["/knowledge/questions", "question"],
  ["/projects", "project"],
  ["/components", "component"],
  ["/failures", "failure"],
  ["/sops", "sop"],
  ["/tests", "test"],
  ["/documents", "document"],
];

function scopeForPathname(pathname: string): Scope {
  return SCOPE_BY_PATH_PREFIX.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "all";
}

// The one global search bar (see TopBar.tsx) - searches every relatable type
// together, with a scope dropdown to narrow to a single one. Debounced live
// results in a dropdown; picking one or hitting Enter navigates straight to
// it rather than to a separate results page.
export function GlobalSearch() {
  const t = useTranslations("topbar");
  const commonT = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const containerRef = useRef<HTMLDivElement>(null);
  // The scope controls are absolutely positioned over the input's end, and
  // their width varies (icon-only vs. a label like "Components" vs. Arabic
  // text, plus the clear button once a scope is active) - so the input's
  // end-padding follows their measured width rather than a fixed pe-*,
  // which let the placeholder/typed text run underneath them.
  const controlsRef = useRef<HTMLDivElement>(null);
  const [controlsWidth, setControlsWidth] = useState(0);
  useEffect(() => {
    const el = controlsRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setControlsWidth(el.offsetWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Same preference that gates the list pages' own search box (Account >
  // Settings > Preferences) - off means no filter gets added automatically
  // anywhere, so the bar always starts from "all" here too. A manual pick
  // from the dropdown below still works regardless; this only governs the
  // automatic part.
  const autoScopeEnabled = useEngineeringListFiltersEnabled();

  const [query, setQuery] = useState("");
  // Keyed by the pathname it was picked on, rather than reset with a plain
  // setScope(...) in a pathname-watching effect - see knowledge/page.tsx's
  // status-filter effect for why (that pattern runs setState synchronously
  // in the effect body, which React's lint rule flags). A manual pick from
  // the dropdown below sticks for as long as you stay on this page; once you
  // navigate elsewhere the override's pathname no longer matches and it
  // falls back to the auto-detected scope (or "all", if that's disabled) below.
  const [manualScope, setManualScope] = useState<{ pathname: string; scope: Scope } | null>(null);
  const scope =
    manualScope?.pathname === pathname ? manualScope.scope : autoScopeEnabled ? scopeForPathname(pathname) : "all";
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  // Keyboard highlight in the dropdown: 0..results.length-1 are results,
  // results.length is the trailing "See all results" row, -1 is nothing.
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    // `active` drops responses for a query the user has already typed past (or
    // cleared by picking a result) - otherwise a slow earlier request could land
    // last and show results for the wrong text, or reopen the closed dropdown.
    let active = true;
    const handle = setTimeout(() => {
      setIsSearching(true);
      quickSearch(trimmed, scope === "all" ? undefined : scope)
        .then(
          (data) => {
            if (!active) return;
            setResults(data.results);
            setActiveIndex(-1);
            setIsOpen(true);
          },
          () => {
            if (active) setResults([]);
          },
        )
        .finally(() => {
          if (active) setIsSearching(false);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(handle);
      setIsSearching(false);
    };
  }, [query, scope]);

  // Leaving the bar empty once a destination is picked - the search page has
  // its own query box, and a stale query here would just reopen old results.
  function resetBar() {
    setIsOpen(false);
    setQuery("");
    setResults(null);
    setActiveIndex(-1);
    inputRef.current?.blur();
  }

  function goToSearchPage() {
    const trimmed = query.trim();
    if (!trimmed) return;
    resetBar();
    const params = new URLSearchParams({ q: trimmed });
    if (scope !== "all") params.set("type", scope);
    router.push(`/knowledge/search?${params.toString()}`);
  }

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleSelect(result: SearchResult) {
    resetBar();
    router.push(`${RELATABLE_ROUTE_PREFIX[result.type]}/${result.id}`);
  }

  const dropdownVisible = isOpen && Boolean(query.trim());
  // Results plus the "See all results" row, when there are results to show.
  const optionCount = !isSearching && results && results.length > 0 ? results.length + 1 : 0;

  function moveActive(next: number) {
    setActiveIndex(next);
    // Keep the highlighted row visible inside the scrollable dropdown.
    requestAnimationFrame(() => {
      listRef.current?.querySelector(`#global-search-option-${next}`)?.scrollIntoView({ block: "nearest" });
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!results || results.length === 0) return;
      e.preventDefault();
      if (!dropdownVisible) {
        setIsOpen(true);
        moveActive(e.key === "ArrowDown" ? 0 : optionCount - 1);
        return;
      }
      if (optionCount === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      moveActive((activeIndex + step + optionCount) % optionCount);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (dropdownVisible && results && activeIndex >= 0 && activeIndex < results.length) {
        handleSelect(results[activeIndex]);
      } else {
        goToSearchPage();
      }
    }
  }

  const scopeLabels: Record<Scope, string> = {
    all: t(SCOPE_LABEL_KEYS.all),
    article: t(SCOPE_LABEL_KEYS.article),
    question: t(SCOPE_LABEL_KEYS.question),
    project: t(SCOPE_LABEL_KEYS.project),
    component: t(SCOPE_LABEL_KEYS.component),
    failure: t(SCOPE_LABEL_KEYS.failure),
    sop: t(SCOPE_LABEL_KEYS.sop),
    test: t(SCOPE_LABEL_KEYS.test),
    document: t(SCOPE_LABEL_KEYS.document),
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <Icon name="search" className="absolute start-4 top-1/2 -translate-y-1/2 text-outline" />
      <input
        ref={inputRef}
        className="w-full bg-surface-container-low border border-outline-variant rounded-xl py-2 ps-12 pe-16 text-ellipsis text-body-md font-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
        placeholder={t("searchPlaceholder")}
        type="text"
        // controls' own width + their end-2 offset + a small gap before the text
        style={controlsWidth ? { paddingInlineEnd: controlsWidth + 12 } : undefined}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => results && setIsOpen(true)}
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-expanded={dropdownVisible}
        aria-controls="global-search-results"
        aria-autocomplete="list"
        aria-activedescendant={dropdownVisible && activeIndex >= 0 ? `global-search-option-${activeIndex}` : undefined}
      />
      <div ref={controlsRef} className="absolute end-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
        <Menu
          align="end"
          trigger={
            <button
              type="button"
              className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-full font-label-caps text-label-caps uppercase transition-colors ${
                scope === "all"
                  ? "text-on-surface-variant hover:bg-surface-variant"
                  : "bg-primary/10 text-primary border border-primary/20"
              }`}
            >
              {/* Below `sm` the bar is too narrow to reserve enough end-padding
                  for a long label like "Components" without it overlapping the
                  placeholder/typed text - an icon (when a specific scope is
                  active) takes a fraction of the space instead. */}
              {scope !== "all" && <Icon name={RELATABLE_ICON[scope]} size={14} className="sm:hidden" />}
              <span className="hidden sm:inline">{scopeLabels[scope]}</span>
              <Icon name="expand_more" size={16} />
            </button>
          }
          items={(["all", ...CONTENT_TYPES] as Scope[]).map((value) => ({
            label: scopeLabels[value],
            onSelect: () => setManualScope({ pathname, scope: value }),
          }))}
        />
        {/* A removable "pill" once a scope is active - clicking it clears
            straight back to "all" without reopening the Menu above, which
            stays for *picking* a scope. */}
        {scope !== "all" && (
          <button
            type="button"
            onClick={() => setManualScope({ pathname, scope: "all" })}
            aria-label={commonT("removeFilter")}
            className="rounded-full p-1 text-primary hover:bg-primary/20 transition-colors"
          >
            <Icon name="close" size={14} />
          </button>
        )}
      </div>

      {dropdownVisible && (
        <div className="absolute top-full mt-2 start-0 end-0 bg-surface-container-lowest border border-outline-variant rounded-xl shadow-[0_4px_16px_0_rgba(0,0,0,0.12)] max-h-[400px] overflow-y-auto z-50">
          {isSearching ? (
            <p className="px-4 py-3 font-body-md text-body-md text-on-surface-variant">{t("searching")}</p>
          ) : !results || results.length === 0 ? (
            <p className="px-4 py-3 font-body-md text-body-md text-on-surface-variant">{t("noSearchResults")}</p>
          ) : (
            <ul ref={listRef} id="global-search-results" role="listbox" className="py-1">
              {results.map((result, i) => (
                <li key={`${result.type}-${result.id}`}>
                  <button
                    type="button"
                    id={`global-search-option-${i}`}
                    role="option"
                    aria-selected={i === activeIndex}
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(i)}
                    onClick={() => handleSelect(result)}
                    className={`flex w-full items-start gap-3 px-4 py-2.5 text-start transition-colors ${
                      i === activeIndex ? "bg-surface-variant" : "hover:bg-surface-variant"
                    }`}
                  >
                    <Icon
                      name={RELATABLE_ICON[result.type]}
                      size={18}
                      className="mt-0.5 text-on-surface-variant shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="block font-body-md text-body-md text-on-surface truncate">{result.title}</span>
                      <ItemContextLine category={result.category} collections={result.collection_memberships} />
                      {result.excerpt && (
                        <span className="block font-body-md text-body-md text-on-surface-variant truncate">
                          {result.excerpt}
                        </span>
                      )}
                      {result.matched_files && result.matched_files.length > 0 && (
                        <span className="flex items-center gap-1 font-body-sm text-body-sm text-on-surface-variant">
                          <Icon name="attach_file" size={14} className="shrink-0" />
                          <span className="truncate">{t("foundIn", { files: result.matched_files.join(", ") })}</span>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
              <li role="presentation" className="border-t border-outline-variant mt-1 pt-1">
                <button
                  type="button"
                  id={`global-search-option-${results.length}`}
                  role="option"
                  aria-selected={activeIndex === results.length}
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActiveIndex(results.length)}
                  onClick={goToSearchPage}
                  className={`w-full px-4 py-2.5 text-start font-label-caps text-label-caps uppercase text-primary transition-colors ${
                    activeIndex === results.length ? "bg-surface-variant" : "hover:bg-surface-variant"
                  }`}
                >
                  {t("seeAllResults", { query })}
                </button>
              </li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
