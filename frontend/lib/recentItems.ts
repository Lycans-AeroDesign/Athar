import type { TrashType } from "@/lib/api/types";

/** Anything with its own detail page: the relatable types plus courses. */
export type RecentType = TrashType;

export interface RecentItem {
  type: RecentType;
  id: string;
  title: string;
}

const KEY_PREFIX = "athar.recent.";
const MAX_ITEMS = 8;
const EMPTY: readonly RecentItem[] = [];

const listeners = new Set<() => void>();
// useSyncExternalStore needs the same array back until something changes.
let cache: { key: string; raw: string | null; items: readonly RecentItem[] } | null = null;

// Keyed by account: the titles can be of restricted items, and workshop
// computers are shared.
function storageKey(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

export function readRecentItems(userId: string): readonly RecentItem[] {
  const key = storageKey(userId);
  try {
    const raw = window.localStorage.getItem(key);
    if (cache?.key === key && cache.raw === raw) return cache.items;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const items = Array.isArray(parsed)
      ? parsed.filter((item): item is RecentItem => Boolean(item?.type && item?.id && item?.title))
      : EMPTY;
    cache = { key, raw, items };
    return items;
  } catch {
    // Storage disabled, or something else wrote to the key.
    return EMPTY;
  }
}

function write(userId: string, items: readonly RecentItem[]) {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(items));
  } catch {
    // Private browsing / quota exceeded - the list just won't persist.
  }
  listeners.forEach((listener) => listener());
}

export function recordRecentItem(userId: string, { type, id, title }: RecentItem): void {
  const rest = readRecentItems(userId).filter((item) => !(item.type === type && item.id === id));
  write(userId, [{ type, id, title }, ...rest].slice(0, MAX_ITEMS));
}

export function forgetRecentItem(userId: string, type: RecentType, id: string): void {
  const items = readRecentItems(userId);
  const rest = items.filter((item) => !(item.type === type && item.id === id));
  if (rest.length !== items.length) write(userId, rest);
}

/** Every account's list on this device - called on logout. */
export function clearRecentItems(): void {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(KEY_PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // Storage disabled - nothing was saved either.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeRecentItems(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
