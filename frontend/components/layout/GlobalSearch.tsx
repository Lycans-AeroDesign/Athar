"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { ItemContextLine } from "@/components/knowledge/ItemContextLine";
import { Icon } from "@/components/ui/Icon";
import { Menu } from "@/components/ui/Menu";
import { usePathname, useRouter } from "@/i18n/navigation";
import { quickSearch } from "@/lib/api/knowledge";
import type { RelatableType, SearchResult } from "@/lib/api/types";
import { useEngineeringListFiltersEnabled } from "@/lib/auth/permissions";
import { matchCommands, useCreateCommands, useNavigateCommands } from "@/lib/commands";
import { ITEM_ICON, ITEM_ROUTE_PREFIX, RELATABLE_ICON, RELATABLE_ROUTE_PREFIX } from "@/lib/knowledgeTypes";
import { useRecentItems } from "@/lib/useRecentItems";

type Scope = "all" | RelatableType;

/** One selectable row of the dropdown, whatever it stands for. */
interface Option {
  key: string;
  icon: string;
  label: string;
  href: string;
  /** Set on search results, which also show where they belong and what matched. */
  result?: SearchResult;
}

interface Section {
  key: string;
  title?: string;
  options: Option[];
}

const MAX_RECENT = 5;
const MAX_CREATE = 4;
const MAX_MATCHING_COMMANDS = 4;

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

// Apple keyboards have no Ctrl+K habit. Read through useSyncExternalStore so the server render agrees.
const noopSubscribe = () => () => {};
const readShortcutLabel = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K");

function scopeForPathname(pathname: string): Scope {
  return SCOPE_BY_PATH_PREFIX.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "all";
}

// The one search and command bar (see TopBar.tsx), opened from anywhere with Ctrl/Cmd+K. Empty, it
// offers recent items and things to create; with text it lists matching commands ("New failure",
// "Go to Tests") above debounced results from every relatable type, with a scope menu to narrow to
// one. Enter without a highlighted row opens the full results page.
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
  // Keyboard highlight: an index into every row of the dropdown in order, -1 for none.
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const commandsT = useTranslations("commands");
  const recentItems = useRecentItems();
  const createCommands = useCreateCommands();
  const navigateCommands = useNavigateCommands();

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

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // On document, so it runs after (and yields to) anything on the page that handled the keys itself.
  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() !== "k") return;
      // Behind an open dialog the bar is out of reach.
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
      setIsOpen(true);
    }
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  function openPath(path: string) {
    resetBar();
    router.push(path);
  }

  const trimmedQuery = query.trim();
  const searchParams = new URLSearchParams({ q: trimmedQuery });
  if (scope !== "all") searchParams.set("type", scope);
  const searchPageHref = `/knowledge/search?${searchParams.toString()}`;
  const toOption = ({ id, icon, label, href }: { id: string; icon: string; label: string; href: string }): Option => ({
    key: id,
    icon,
    label,
    href,
  });
  const sections: Section[] = (
    trimmedQuery
      ? [
          {
            key: "commands",
            title: commandsT("actions"),
            options: matchCommands([...createCommands, ...navigateCommands], trimmedQuery, MAX_MATCHING_COMMANDS).map(
              toOption,
            ),
          },
          {
            key: "results",
            title: commandsT("results"),
            options: isSearching
              ? []
              : (results ?? []).map((result) => ({
                  key: `${result.type}-${result.id}`,
                  icon: RELATABLE_ICON[result.type],
                  label: result.title,
                  result,
                  href: `${RELATABLE_ROUTE_PREFIX[result.type]}/${result.id}`,
                })),
          },
          {
            key: "all",
            options:
              !isSearching && results?.length
                ? [{ key: "all", icon: "search", label: t("seeAllResults", { query }), href: searchPageHref }]
                : [],
          },
        ]
      : [
          {
            key: "recent",
            title: commandsT("recent"),
            options: recentItems.slice(0, MAX_RECENT).map((item) => ({
              key: `${item.type}-${item.id}`,
              icon: ITEM_ICON[item.type],
              label: item.title,
              href: `${ITEM_ROUTE_PREFIX[item.type]}/${item.id}`,
            })),
          },
          {
            key: "create",
            title: commandsT("create"),
            options: createCommands.slice(0, MAX_CREATE).map(toOption),
          },
        ]
  ).filter((section) => section.options.length > 0);
  const options = sections.flatMap((section) => section.options);
  const showStatus = trimmedQuery !== "" && (isSearching || results !== null) && !(results?.length && !isSearching);
  const dropdownVisible = isOpen && (options.length > 0 || showStatus);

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
      if (options.length === 0) return;
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      if (!dropdownVisible || activeIndex < 0) {
        setIsOpen(true);
        moveActive(step === 1 ? 0 : options.length - 1);
        return;
      }
      moveActive((activeIndex + step + options.length) % options.length);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (dropdownVisible && options[activeIndex]) openPath(options[activeIndex].href);
      else if (trimmedQuery) openPath(searchPageHref);
    }
  }

  const shortcutLabel = useSyncExternalStore(noopSubscribe, readShortcutLabel, () => "Ctrl K");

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
    <div
      ref={containerRef}
      className="relative w-full"
      onBlur={(event) => {
        // Tabbing out closes the list; moving to the scope menu inside the bar doesn't.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOpen(false);
      }}
    >
      <Icon name="search" className="absolute start-4 top-1/2 -translate-y-1/2 text-outline" />
      <input
        ref={inputRef}
        className="w-full bg-surface-container-low border border-outline-variant rounded-xl py-2 ps-12 pe-16 text-ellipsis text-body-md font-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
        placeholder={t("searchPlaceholder")}
        type="text"
        // controls' own width + their end-2 offset + a small gap before the text
        style={controlsWidth ? { paddingInlineEnd: controlsWidth + 12 } : undefined}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActiveIndex(-1);
          setIsOpen(true);
          if (!e.target.value.trim()) setResults(null);
        }}
        onFocus={() => setIsOpen(true)}
        // A click on the already focused bar (after Escape) reopens it.
        onClick={() => setIsOpen(true)}
        aria-label={t("searchLabel")}
        aria-keyshortcuts="Control+K Meta+K"
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-expanded={dropdownVisible}
        aria-controls="global-search-results"
        aria-autocomplete="list"
        aria-activedescendant={dropdownVisible && activeIndex >= 0 ? `global-search-option-${activeIndex}` : undefined}
      />
      <div ref={controlsRef} className="absolute end-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {!query && (
          <kbd
            aria-hidden="true"
            dir="ltr"
            className="hidden md:inline-block rounded-md border border-outline-variant px-1.5 font-mono-sm text-[11px] leading-5 text-on-surface-variant pointer-events-none"
          >
            {shortcutLabel}
          </kbd>
        )}
        <Menu
          align="end"
          trigger={
            <button
              type="button"
              className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-full font-label-caps text-label-caps transition-colors ${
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
        <div
          ref={listRef}
          id="global-search-results"
          role="listbox"
          aria-label={t("searchLabel")}
          // Phones: the bar is only a sliver between the menu and account buttons, so the list
          // takes the screen's width instead of the bar's.
          className="absolute top-full mt-2 inset-x-0 max-sm:fixed max-sm:top-16 max-sm:mt-0 max-sm:inset-x-2 bg-surface-container-lowest border border-outline-variant rounded-xl shadow-[0_4px_16px_0_rgba(0,0,0,0.12)] max-h-[min(480px,70dvh)] overflow-y-auto z-50 py-1"
        >
          {sections.map((section) => (
            <div
              key={section.key}
              role="group"
              aria-label={section.title}
              className={section.title ? "" : "border-t border-outline-variant mt-1 pt-1"}
            >
              {section.title && (
                <div
                  aria-hidden="true"
                  className="px-4 pt-2 pb-1 font-label-caps text-label-caps text-on-surface-variant"
                >
                  {section.title}
                </div>
              )}
              {section.options.map((option) => {
                const index = options.indexOf(option);
                return (
                  <button
                    key={option.key}
                    type="button"
                    id={`global-search-option-${index}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => openPath(option.href)}
                    className={`flex w-full items-start gap-3 px-4 py-2 text-start transition-colors ${
                      index === activeIndex ? "bg-surface-variant" : ""
                    }`}
                  >
                    <Icon name={option.icon} size={18} className="mt-0.5 text-on-surface-variant shrink-0" />
                    <span className="min-w-0">
                      <span className="block font-body-md text-body-md text-on-surface truncate">{option.label}</span>
                      {option.result && <ResultDetails result={option.result} />}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          {showStatus && (
            <p role="status" className="px-4 py-3 font-body-md text-body-md text-on-surface-variant">
              {isSearching ? t("searching") : t("noSearchResults")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function ResultDetails({ result }: { result: SearchResult }) {
  const t = useTranslations("topbar");
  return (
    <>
      <ItemContextLine category={result.category} collections={result.collection_memberships} />
      {result.excerpt && (
        <span className="block font-body-md text-body-md text-on-surface-variant truncate">{result.excerpt}</span>
      )}
      {result.matched_files && result.matched_files.length > 0 && (
        <span className="flex items-center gap-1 font-body-sm text-body-sm text-on-surface-variant">
          <Icon name="attach_file" size={14} className="shrink-0" />
          <span className="truncate">{t("foundIn", { files: result.matched_files.join(", ") })}</span>
        </span>
      )}
    </>
  );
}
