"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

// useLayoutEffect warns during SSR; same fallback usePersistentFlag.ts uses.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export const SLIDE_DURATION_MS = 200;
const EASING = "cubic-bezier(0.2, 0, 0, 1)";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/**
 * Slides an element into a new position without animating its layout ("FLIP"): when `trigger`
 * changes after a call to the returned `prepare(offset)`, the element is already laid out at its
 * final size and position, so it's shifted back by `offset` pixels and the transform animates to
 * zero. One layout pass instead of one per frame, so a heavy page (tables, diagrams) slides as
 * smoothly as a light one - used for the page column when the side menu collapses or expands.
 *
 * `offset` is logical: positive means "toward the end of the line", so the same value works in
 * right-to-left pages. A `trigger` change without a prior `prepare` (e.g. a saved preference
 * applied on load) doesn't animate, and nothing animates under prefers-reduced-motion.
 */
export function useSlideTransition<T extends HTMLElement>(
  ref: RefObject<T | null>,
  trigger: unknown,
): (offset: number) => void {
  const pending = useRef<number | null>(null);

  useIsomorphicLayoutEffect(() => {
    const offset = pending.current;
    pending.current = null;
    const element = ref.current;
    if (offset === null || offset === 0 || !element) return;
    const rtl = getComputedStyle(element).direction === "rtl";
    return slideFrom(element, rtl ? -offset : offset);
  }, [trigger]);

  return (offset: number) => {
    pending.current = offset;
  };
}

/**
 * The same slide, but measured: call the returned `capture()` just before the state change and
 * the element slides from wherever it was to wherever it ends up. For layouts where the distance
 * isn't a known constant - e.g. an article body moving when its table of contents folds away.
 */
export function useMeasuredSlide<T extends HTMLElement>(ref: RefObject<T | null>, trigger: unknown): () => void {
  const before = useRef<number | null>(null);

  useIsomorphicLayoutEffect(() => {
    const oldLeft = before.current;
    before.current = null;
    const element = ref.current;
    if (oldLeft === null || !element) return;
    const offset = oldLeft - element.getBoundingClientRect().left;
    if (Math.abs(offset) < 1) return;
    return slideFrom(element, offset);
  }, [trigger]);

  return () => {
    before.current = ref.current?.getBoundingClientRect().left ?? null;
  };
}

/** Shows `element` shifted by `offset` physical pixels, then animates it to its real position.
 * Returns the cleanup. Runs after React committed the new layout and before the browser paints
 * it, so the element is never seen at its final position before the offset is applied. */
function slideFrom(element: HTMLElement, offset: number): (() => void) | undefined {
  if (prefersReducedMotion()) return;
  element.style.transition = "none";
  element.style.transform = `translateX(${offset}px)`;
  element.getBoundingClientRect(); // commit the start position before turning the transition on

  const frame = requestAnimationFrame(() => {
    element.style.transition = `transform ${SLIDE_DURATION_MS}ms ${EASING}`;
    element.style.transform = "";
  });
  const finish = (event?: TransitionEvent) => {
    if (event && (event.target !== element || event.propertyName !== "transform")) return;
    element.style.transition = "";
    element.removeEventListener("transitionend", finish);
  };
  element.addEventListener("transitionend", finish);

  return () => {
    cancelAnimationFrame(frame);
    element.removeEventListener("transitionend", finish);
    // Interrupted (toggled again mid-slide, or unmounted): jump to the final position.
    element.style.transition = "";
    element.style.transform = "";
  };
}
