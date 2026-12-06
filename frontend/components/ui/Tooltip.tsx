"use client";

import * as RadixTooltip from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";

interface TooltipProps {
  /** The hover/focus label. */
  content: ReactNode;
  /** The element it describes. Must accept a ref and DOM props (a button, a
   * span...) since Radix attaches the hover/focus handlers to it directly. */
  children: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
}

// A styled replacement for the native `title` hover label: a small dark bubble
// (inverse-surface, so it stands out in both themes) with an arrow, shown after
// a short delay on hover and immediately on keyboard focus. Rendered in a
// portal, so a clipping/scrolling parent can't cut it off, and Radix flips it
// when it would leave the viewport.
//
// Hover-only by nature: touch screens never show it, so the trigger still needs
// its own accessible name (aria-label) - the tooltip is a visual aid on top.
export function Tooltip({ content, children, side = "top" }: TooltipProps) {
  return (
    <RadixTooltip.Provider delayDuration={250} skipDelayDuration={300}>
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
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
