import { forwardRef, type ButtonHTMLAttributes } from "react";

import { Tooltip } from "./Tooltip";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover focus:ring-primary",
  secondary: "bg-surface text-on-surface border border-outline-variant hover:bg-surface-variant focus:ring-primary",
  danger: "bg-error text-on-error hover:opacity-90 focus:ring-error",
  ghost: "text-on-surface-variant hover:bg-surface-variant focus:ring-primary",
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "py-1.5 px-3 text-xs font-semibold",
  md: "py-2 px-4 text-[13px] leading-4 font-semibold",
  lg: "py-2.5 px-5 text-sm font-semibold",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** false swaps the always-on click/keyboard focus ring for a
   * keyboard-only one (focus-visible) - for a compact control like an
   * icon-only view toggle where the active state already reads visually
   * through its background color, so a ring on every mouse click is just
   * noise. Keyboard users still get a ring. Defaults to true (the
   * accessible-by-default behavior every other Button keeps). */
  focusRing?: boolean;
  /** Shows a spinner in front of the label and disables the button (with
   * aria-busy) - for an in-flight async action like a save. */
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "primary",
    size = "md",
    focusRing = true,
    loading = false,
    className,
    disabled,
    title,
    children,
    ...props
  },
  ref,
) {
  // `title` is shown as a Tooltip, not the browser's native label (works on a disabled button too,
  // e.g. "read-only" explanations).
  return (
    <Tooltip content={title} disabled={disabled || loading}>
      <button
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={`inline-flex items-center justify-center gap-1 rounded-lg font-label-caps transition-colors duration-150 focus:outline-none ${
          focusRing ? "focus:ring-2 focus:ring-offset-2" : "focus-visible:ring-2 focus-visible:ring-offset-2"
        } disabled:opacity-60 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className ?? ""}`}
        {...props}
      >
        {loading && (
          <span
            aria-hidden
            className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-current border-t-transparent animate-spin"
          />
        )}
        {children}
      </button>
    </Tooltip>
  );
});
