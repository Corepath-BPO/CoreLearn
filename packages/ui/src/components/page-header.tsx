import type { ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";

export type PageHeaderProps = {
  title: string;
  /** One line of context. Not a tagline. */
  description?: string;
  /** Breadcrumbs or a back link. */
  above?: ReactNode;
  /** Primary and secondary actions, right-aligned on wide screens. */
  actions?: ReactNode;
  /** Tabs or filters that belong to the page, sitting under the title. */
  below?: ReactNode;
  className?: string;
};

/**
 * The top of an admin or learner page.
 *
 * No all-caps eyebrow label above the heading — section 8.6 lists that as a
 * generic tell. Context goes in `above` as a real breadcrumb or back link.
 */
export function PageHeader({
  title,
  description,
  above,
  actions,
  below,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn("border-b border-border pb-5", className)}>
      {above ? <div className="mb-3">{above}</div> : null}

      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl text-balance">{title}</h1>
          {description ? (
            <p className="mt-1.5 max-w-reading text-sm text-pretty text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>

        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>

      {below ? <div className="mt-5">{below}</div> : null}
    </header>
  );
}
