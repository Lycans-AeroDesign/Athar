import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  /** The page's main button(s), beside the title. Filters go in a FilterBar below, not here. */
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="min-w-0 font-display text-display text-on-surface">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {description && <p className="font-body-md text-body-md text-on-surface-variant max-w-3xl">{description}</p>}
    </div>
  );
}
