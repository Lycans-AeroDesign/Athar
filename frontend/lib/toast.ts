export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastInput {
  message: string;
  tone?: "success" | "error";
  action?: ToastAction;
}

export interface ToastEntry extends ToastInput {
  id: number;
}

// More than this at once is noise, and covers the page on a phone.
const MAX_TOASTS = 3;

// A module store rather than React context: a toast is usually raised right
// before navigating away, so it can't belong to the page that raised it.
let toasts: readonly ToastEntry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function publish(next: readonly ToastEntry[]) {
  toasts = next;
  listeners.forEach((listener) => listener());
}

/** Shows a short confirmation at the bottom of the screen (components/ui/Toaster.tsx). */
export function toast(input: ToastInput): number {
  const id = nextId++;
  publish([...toasts, { ...input, id }].slice(-MAX_TOASTS));
  return id;
}

export function dismissToast(id: number): void {
  if (toasts.some((entry) => entry.id === id)) publish(toasts.filter((entry) => entry.id !== id));
}

export function clearToasts(): void {
  if (toasts.length > 0) publish([]);
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getToasts(): readonly ToastEntry[] {
  return toasts;
}
