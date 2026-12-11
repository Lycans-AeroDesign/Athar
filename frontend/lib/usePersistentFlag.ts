"use client";

import { useEffect, useLayoutEffect, useState } from "react";

// useLayoutEffect warns during SSR; same fallback ViewModeToggle.tsx uses.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * A boolean UI preference remembered in localStorage (e.g. a collapsed side
 * panel). Read after mount rather than as the initial state, so the server
 * render and hydration agree on `defaultValue`.
 */
export function usePersistentFlag(storageKey: string, defaultValue = false): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(defaultValue);

  useIsomorphicLayoutEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === "1" || saved === "0") setValue(saved === "1");
    } catch {
      // Private browsing / storage disabled - keep the default.
    }
  }, [storageKey]);

  function update(next: boolean) {
    setValue(next);
    try {
      window.localStorage.setItem(storageKey, next ? "1" : "0");
    } catch {
      // Private browsing / quota exceeded - the choice just won't persist.
    }
  }

  return [value, update];
}

/** Shared keys, so a panel's collapsed state follows the reader from page to page. */
export const TOC_COLLAPSED_KEY = "athar.toc.collapsed";
export const RELATED_COLLAPSED_KEY = "athar.related.collapsed";
/** Whether the desktop side menu is collapsed to an icon rail (components/layout/SideNav.tsx). */
export const SIDENAV_COLLAPSED_KEY = "athar.sidenav.collapsed";
