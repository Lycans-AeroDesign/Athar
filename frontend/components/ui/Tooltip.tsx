"use client";

import * as RadixTooltip from "@radix-ui/react-tooltip";
import type { FocusEvent, ReactNode } from "react";

interface TooltipProps {
  /** The hover/focus label. */
  content: ReactNode;
  /** The element it describes. Must accept a ref and DOM props (a button, a
   * span...) since Radix attaches the hover/focus handlers to it directly. */
  children: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  /** The trigger is a disabled button: browsers send it no pointer events, so the tooltip is
   * hung on a wrapping span instead (Radix's documented workaround). */
  disabled?: boolean;
}

// A styled replacement for the native `title` hover label: a small dark bubble
// (inverse-surface, so it stands out in both themes) with an arrow, shown after
// a short delay on hover and immediately on keyboard focus. Rendered in a
// portal, so a clipping/scrolling parent can't cut it off, and Radix flips it
// when it would leave the viewport.
//
// Hover-only by nature: touch screens never show it, so the trigger still needs
// its own accessible name (aria-label) - the tooltip is a visual aid on top.
//
// Use this instead of a native `title` everywhere (IconButton and Button do it for you).
// Nesting with another Radix trigger: put the Tooltip outside, e.g.
// <Tooltip><Popover.Trigger asChild><button/></Popover.Trigger></Tooltip>, since the outer
// trigger's props have to reach something that forwards them. Exception: an <iframe>'s title
// is its accessible name, not a hover label - keep it.
// Radix opens a tooltip on any focus - including a dialog moving focus to its first button when
// it opens, which would pop a bubble up unasked. Only keyboard focus (:focus-visible) opens it;
// preventDefault is Radix's documented way to skip its own handler.
function ignoreNonKeyboardFocus(event: FocusEvent<HTMLElement>) {
  let keyboard = true;
  try {
    keyboard = event.currentTarget.matches(":focus-visible");
  } catch {
    // A browser without :focus-visible - keep Radix's behavior.
  }
  if (!keyboard) event.preventDefault();
}

export function Tooltip({ content, children, side = "top", disabled = false }: TooltipProps) {
  if (content === null || content === undefined || content === "") return <>{children}</>;
  return (
    <RadixTooltip.Provider delayDuration={250} skipDelayDuration={300}>
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild onFocus={ignoreNonKeyboardFocus}>
          {disabled ? <span className="inline-flex">{children}</span> : children}
        </RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content
            side={side}
            sideOffset={6}
            collisionPadding={8}
            className="z-50 max-w-xs rounded-md bg-inverse-surface px-2.5 py-1.5 font-body-md text-xs leading-4 font-medium text-inverse-on-surface shadow-[0_4px_16px_0_rgba(0,0,0,0.16)] animate-fade-in-up select-none"
          >
            {content}
            <RadixTooltip.Arrow className="fill-inverse-surface" width={10} height={5} />
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}
