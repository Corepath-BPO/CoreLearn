import type { ReactNode } from "react";

/** A labelled frame around one component state on the kitchen sink. */
export function Specimen({
  label,
  note,
  children,
  wide = false,
}: {
  label: string;
  note?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <div className="flex items-baseline justify-between gap-3 pb-2">
        <p className="font-mono text-xs text-muted-foreground">{label}</p>
      </div>
      <div className="rounded-card border border-border bg-card p-5">{children}</div>
      {note ? <p className="pt-2 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

export function SpecimenGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-6 sm:grid-cols-2">{children}</div>;
}
