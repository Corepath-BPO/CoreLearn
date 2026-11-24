import type { ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";

/**
 * A strip of items sliding sideways, for a list whose point is how long it is
 * rather than any one entry. It pauses under the cursor and stands still under
 * reduced motion. The list is written out twice so the loop has no seam;
 * assistive tech hears it once.
 */
export function Marquee({
  label,
  items,
  className,
}: {
  label: string;
  items: readonly { key: string; content: ReactNode }[];
  className?: string;
}) {
  const row = (hidden: boolean) => (
    <ul
      aria-hidden={hidden || undefined}
      aria-label={hidden ? undefined : label}
      className="flex shrink-0 gap-3 pr-3"
    >
      {items.map((item) => (
        <li key={item.key} className="shrink-0">
          {item.content}
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className={cn(
        "marquee relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)]",
        className,
      )}
    >
      <div className="marquee-track flex w-max">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
