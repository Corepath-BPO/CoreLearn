import type { ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";

/**
 * The marketing site's layout primitives.
 *
 * Three components rather than repeating the same wrapper classes on every
 * section: the vertical rhythm of a marketing page is the main thing holding
 * it together, and a page that sets its own padding per section drifts within
 * a week.
 */

export function Section({
  children,
  className,
  tone = "default",
  labelledBy,
}: {
  children: ReactNode;
  className?: string;
  /** `muted` banded sections break up a long page without adding borders. */
  tone?: "default" | "muted" | "brand";
  labelledBy?: string;
}) {
  return (
    <section
      {...(labelledBy ? { "aria-labelledby": labelledBy } : {})}
      className={cn(
        "px-4 py-16 sm:px-6 sm:py-20",
        tone === "muted" && "bg-muted/40",
        tone === "brand" && "bg-primary-soft",
        className,
      )}
    >
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  );
}

export function SectionHeading({
  id,
  eyebrow,
  title,
  body,
  centred = false,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  body?: string;
  centred?: boolean;
}) {
  return (
    <div className={cn("max-w-reading pb-10", centred && "mx-auto text-center")}>
      {eyebrow ? (
        <p className="pb-2 text-sm font-medium text-primary-strong">{eyebrow}</p>
      ) : null}
      <h2 id={id} className="font-display text-3xl text-balance sm:text-4xl">
        {title}
      </h2>
      {body ? (
        <p className="pt-4 text-lg text-pretty text-muted-foreground">{body}</p>
      ) : null}
    </div>
  );
}

export function FeatureCard({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col rounded-card border border-border bg-card p-6">
      <span
        aria-hidden
        className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground"
      >
        {icon}
      </span>
      <h3 className="pt-4 font-display text-lg">{title}</h3>
      <p className="pt-2 text-pretty text-muted-foreground">{children}</p>
    </div>
  );
}
