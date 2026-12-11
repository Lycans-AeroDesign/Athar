"use client";

import { useTranslations } from "next-intl";

import { IconButton } from "@/components/ui/IconButton";
import type { TocHeading } from "@/lib/toc";

interface TableOfContentsProps {
  headings: TocHeading[];
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}

// Sticky left sidebar for long markdown bodies (articles, SOPs). Collapsing it
// shrinks it to a narrow icon rail so the body can take the freed width; the
// caller owns the state (see usePersistentFlag) because the body's max width
// depends on it too. Desktop only, like before - on small screens the body
// already spans the full width.
export function TableOfContents({ headings, collapsed, onCollapsedChange }: TableOfContentsProps) {
  const t = useTranslations("knowledge.article");

  if (headings.length === 0) return null;

  if (collapsed) {
    return (
      <aside className="hidden lg:flex shrink-0 sticky top-6 flex-col items-center animate-panel-in-start">
        <IconButton
          icon="toc"
          variant="secondary"
          aria-label={t("showContents")}
          aria-expanded={false}
          onClick={() => onCollapsedChange(false)}
        />
      </aside>
    );
  }

  return (
    <aside className="hidden lg:block w-56 shrink-0 sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto animate-panel-in-start">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-wider">
          {t("tableOfContents")}
        </h3>
        <IconButton
          icon="left_panel_close"
          size={18}
          className="p-1"
          aria-label={t("hideContents")}
          aria-expanded
          onClick={() => onCollapsedChange(true)}
        />
      </div>
      <ul className="space-y-2 font-body-md text-body-md border-s border-outline-variant">
        {headings.map((heading) => (
          <li key={heading.slug} className={heading.level === 3 ? "ps-6" : "ps-3"}>
            <a href={`#${heading.slug}`} className="text-on-surface-variant hover:text-primary transition-colors">
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </aside>
  );
}
