import type { ReactNode } from "react";

import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { StaggerItem } from "@/components/motion/reveal";
import { SpotlightCard } from "@/components/motion/spotlight-card";
import type { Tone } from "@/lib/tone";

/** One feature: a card in its tone that tips up into place, leans toward the cursor and lights under it. */
export function FeatureTile({
  icon: Icon,
  title,
  tone,
  children,
  className,
}: {
  icon: PhosphorIcon;
  title: string;
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <StaggerItem as="li" className={cn("h-full", className)}>
      <SpotlightCard tone={tone} tilt className="flex flex-col gap-4 p-6 sm:p-7">
        <span
          aria-hidden
          className="tone-chip tone-glow flex size-11 items-center justify-center rounded-full"
        >
          <Icon size={22} weight={ICON_WEIGHT} />
        </span>
        <h3 className="font-display text-lg sm:text-xl">{title}</h3>
        <p className="text-pretty text-muted-foreground">{children}</p>
      </SpotlightCard>
    </StaggerItem>
  );
}

/** A section's audience, as a chip in its tone. */
export function AudienceChip({
  icon: Icon,
  children,
}: {
  icon: PhosphorIcon;
  children: ReactNode;
}) {
  return (
    <p className="tone-chip inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium">
      <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
      {children}
    </p>
  );
}
