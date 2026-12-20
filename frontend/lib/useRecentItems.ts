import { useEffect, useSyncExternalStore } from "react";

import { useAuth } from "@/lib/auth/AuthProvider";

import {
  readRecentItems,
  recordRecentItem,
  subscribeRecentItems,
  type RecentItem,
  type RecentType,
} from "./recentItems";

const EMPTY: readonly RecentItem[] = [];

/** What the viewer opened most recently on this device, newest first. */
export function useRecentItems(): readonly RecentItem[] {
  const { user } = useAuth();
  const userId = user?.id;
  return useSyncExternalStore(
    subscribeRecentItems,
    () => (userId ? readRecentItems(userId) : EMPTY),
    () => EMPTY,
  );
}

/** Puts the item a detail page is showing at the top of the viewer's recent items. Pass a null
 * title until it has loaded. */
export function useRecordRecent(type: RecentType, id: string, title: string | null | undefined): void {
  const { user } = useAuth();
  const userId = user?.id;
  useEffect(() => {
    if (userId && title) recordRecentItem(userId, { type, id, title });
  }, [userId, type, id, title]);
}
