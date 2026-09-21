import type { ReactNode } from "react";

export function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border py-10 first:border-t-0">
      <h2 className="font-display text-2xl">{title}</h2>
      {note ? (
        <p className="mt-2 max-w-reading text-sm text-muted-foreground">{note}</p>
      ) : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}
