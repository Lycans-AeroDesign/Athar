import Image from "next/image";
import { asset, type Screenshot } from "@/content/site";
import { ArrowUpRight } from "./icons";

const isExternal = (href: string) => /^https?:\/\//.test(href);

/** Link styled as a button. External links open in a new tab with a hidden hint. */
export function LinkButton({
  href,
  variant = "primary",
  children,
  className = "",
}: {
  href: string;
  variant?: "primary" | "secondary";
  children: React.ReactNode;
  className?: string;
}) {
  const ext = isExternal(href);
  const styles =
    variant === "primary"
      ? "bg-accent text-accent-fg hover:bg-accent-hover"
      : "border border-line-strong text-fg hover:border-fg-subtle";
  return (
    <a
      href={href}
      {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-md px-5 text-sm font-medium transition-colors ${styles} ${className}`}
    >
      {children}
      {ext && <span className="sr-only"> (opens in a new tab)</span>}
    </a>
  );
}

/** Inline text link; external links get an arrow and open in a new tab. */
export function TextLink({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  const ext = isExternal(href);
  return (
    <a
      href={href}
      {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`inline-flex items-center gap-1 text-accent underline decoration-accent/30 underline-offset-4 transition-colors hover:decoration-accent ${className}`}
    >
      {children}
      {ext && <ArrowUpRight className="h-3.5 w-3.5" />}
      {ext && <span className="sr-only"> (opens in a new tab)</span>}
    </a>
  );
}

/** Page section with a hairline top rule. */
export function Section({
  id,
  children,
  className = "",
  labelledBy,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={`relative border-t border-line ${className}`}>
      <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 md:py-32">{children}</div>
    </section>
  );
}

/** Section heading, one size and weight everywhere. */
export function SectionHeading({ id, children, className = "" }: { id: string; children: React.ReactNode; className?: string }) {
  return (
    <h2
      id={id}
      className={`text-3xl leading-[1.15] font-medium tracking-[-0.02em] text-balance md:text-[2.5rem] ${className}`}
    >
      {children}
    </h2>
  );
}

/** Product screenshot: hairline border and a soft shadow, no fake browser chrome. */
export function BrowserFrame({
  shot,
  priority = false,
  sizes = "(min-width: 1152px) 1100px, 100vw",
  className = "",
}: {
  shot: Screenshot;
  priority?: boolean;
  sizes?: string;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-line-strong bg-panel ${className}`}
      style={{ boxShadow: "var(--shot-shadow)" }}
    >
      <Image
        src={asset(shot.src)}
        width={shot.width}
        height={shot.height}
        alt={shot.alt}
        sizes={sizes}
        priority={priority}
        className="block h-auto w-full"
      />
    </div>
  );
}
