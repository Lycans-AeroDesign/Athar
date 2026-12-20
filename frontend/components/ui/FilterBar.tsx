"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { Icon } from "./Icon";
import { INPUT_CLASS } from "./inputStyles";

interface FilterBarProps {
  children: ReactNode;
  /** Shows "Clear filters" when given - pass it only while something is filtered. */
  onClear?: () => void;
}

/** The row of search box + pickers between a list page's header and its results. */
export function FilterBar({ children, onClear }: FilterBarProps) {
  const t = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center gap-3">
      {children}
      {onClear && (
        <Button variant="ghost" onClick={onClear}>
          <Icon name="close" size={16} />
          {t("clearFilters")}
        </Button>
      )}
    </div>
  );
}

/** One picker's slot: two per row on a phone, a fixed width from `sm` up. */
export function FilterField({ children, className = "sm:w-48" }: { children: ReactNode; className?: string }) {
  return <div className={`flex-1 min-w-36 sm:flex-none ${className}`}>{children}</div>;
}

export function FilterSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const t = useTranslations("common");
  const label = placeholder ?? t("searchThisList");
  return (
    <div className="relative w-full sm:w-64">
      <Icon
        name="search"
        size={18}
        className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
      />
      <input
        type="search"
        // The browser's own clear "x" would double up with "Clear filters".
        className={`${INPUT_CLASS} !ps-10 [&::-webkit-search-cancel-button]:appearance-none`}
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** Shown instead of a section's "nothing here yet" when it's the filters that left the list empty. */
export function NoMatches({ onClear }: { onClear: () => void }) {
  const t = useTranslations("common");
  return (
    <EmptyState
      icon="search"
      message={t("noFilterMatches")}
      action={
        <Button variant="secondary" onClick={onClear}>
          {t("clearFilters")}
        </Button>
      }
    />
  );
}
