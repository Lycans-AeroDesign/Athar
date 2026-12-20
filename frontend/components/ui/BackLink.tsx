"use client";

import type { MouseEvent, ReactNode } from "react";

import { Link, useRouter } from "@/i18n/navigation";
import { listHref } from "@/lib/listFilters";

import { Icon } from "./Icon";

/** The "Back to ..." link above a detail page. Returns to the list as it was last filtered. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();

  // Resolved on click, not while rendering: the saved filters are in sessionStorage, which the
  // server render can't see. A modified click keeps its normal new-tab behaviour.
  function handleClick(event: MouseEvent) {
    const target = listHref(href);
    if (target === href || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.push(target);
  }

  return (
    <Link
      href={href}
      onClick={handleClick}
      className="inline-flex items-center gap-1 font-label-caps text-label-caps text-on-surface-variant hover:text-on-surface transition-colors"
    >
      <Icon name="arrow_back" size={16} />
      {children}
    </Link>
  );
}
