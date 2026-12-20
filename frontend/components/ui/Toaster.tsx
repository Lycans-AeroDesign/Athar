"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";

import { clearToasts, dismissToast, getToasts, subscribeToasts, type ToastEntry } from "@/lib/toast";

import { Icon } from "./Icon";

const DURATION_MS = 4000;
// Long enough to notice, read and reach for Undo.
const ACTION_DURATION_MS = 8000;
const EMPTY: readonly ToastEntry[] = [];

/** Renders whatever lib/toast.ts holds. Mounted once, in the protected layout, so a toast raised
 * just before a navigation is still there on the next page. */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, () => EMPTY);

  // Logging out unmounts the shell - don't show one person's toasts to the next.
  useEffect(() => clearToasts, []);

  return (
    <div
      // Always in the page: a live region that appears together with its text isn't announced.
      role="status"
      aria-live="polite"
      className="fixed bottom-4 inset-x-4 sm:start-auto sm:end-6 sm:bottom-6 sm:w-96 z-[60] flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((entry) => (
        <ToastCard key={entry.id} entry={entry} />
      ))}
    </div>
  );
}

function ToastCard({ entry }: { entry: ToastEntry }) {
  const t = useTranslations("modal");
  const [paused, setPaused] = useState(false);
  const { id, action, tone = "success" } = entry;

  useEffect(() => {
    if (paused) return;
    const handle = setTimeout(() => dismissToast(id), action ? ACTION_DURATION_MS : DURATION_MS);
    return () => clearTimeout(handle);
  }, [id, action, paused]);

  return (
    <div
      className="pointer-events-auto animate-fade-in-up flex items-center gap-3 rounded-xl bg-inverse-surface text-inverse-on-surface ps-4 pe-2 py-2 shadow-[0_8px_24px_0_rgba(0,0,0,0.24)]"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon name={tone === "error" ? "warning" : "check_circle"} size={18} className="shrink-0" />
      <p className="flex-1 min-w-0 py-1 font-body-md text-body-md line-clamp-2 break-words">{entry.message}</p>
      {action && (
        <button
          type="button"
          onClick={() => {
            dismissToast(id);
            action.onAction();
          }}
          className="shrink-0 rounded-lg px-3 py-1.5 font-body-md text-body-md font-semibold text-inverse-primary hover:bg-inverse-on-surface/10 focus-visible:outline-2 focus-visible:outline-current transition-colors"
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => dismissToast(id)}
        aria-label={t("close")}
        className="shrink-0 rounded-lg p-1.5 opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-current transition-opacity"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
