import { forwardRef, type ButtonHTMLAttributes } from "react";

import { Icon } from "./Icon";
import { Tooltip } from "./Tooltip";

type Variant = "secondary" | "danger" | "ghost";

const VARIANT_CLASSES: Record<Variant, string> = {
  secondary: "bg-surface text-on-surface border border-outline-variant hover:bg-surface-variant focus:ring-primary",
  danger: "text-error hover:bg-error-container focus:ring-error",
  ghost: "text-on-surface-variant hover:bg-surface-variant hover:text-on-surface focus:ring-primary",
};

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  variant?: Variant;
  size?: number;
  /** Solid instead of outlined, e.g. an item that is bookmarked. */
  iconFilled?: boolean;
  "aria-label": string;
}

// A compact, square counterpart to Button - for toolbars where a labeled
// button would take too much space (e.g. the article/question detail page's
// actions in DetailActions). aria-label is required since
// there's no visible text; it also fills the hover Tooltip unless a caller
// passes its own `title` (which becomes the tooltip, not a native title) -
// centralized here so every icon-only button gets a hover label for free.
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, variant = "ghost", size = 18, iconFilled, className, title, ...props },
  ref,
) {
  return (
    <Tooltip content={title ?? props["aria-label"]} disabled={props.disabled}>
      <button
        ref={ref}
        type="button"
        className={`inline-flex items-center justify-center p-2 rounded-lg transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${className ?? ""}`}
        {...props}
      >
        <Icon name={icon} size={size} filled={iconFilled} />
      </button>
    </Tooltip>
  );
});
