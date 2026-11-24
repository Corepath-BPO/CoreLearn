import { Check, Minus } from "@phosphor-icons/react/dist/ssr";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { StaggerItem } from "@/components/motion/reveal";
import { SpotlightCard } from "@/components/motion/spotlight-card";
import type { Tone } from "@/lib/tone";

export type Plan = {
  name: string;
  price: string;
  cadence?: string;
  summary: string;
  cta: { label: string; href: string };
  featured?: boolean;
  tone: Tone;
  includes: string[];
  excludes?: string[];
};

/**
 * One plan, in its own tone: it tips up into place with the others, leans
 * toward the cursor, and lights under it. The recommended plan also carries
 * the light that runs around its border.
 */
export function PlanCard({ plan }: { plan: Plan }) {
  return (
    <StaggerItem as="li" className="h-full">
      <SpotlightCard
        tone={plan.tone}
        tilt
        className={cn(
          "flex flex-col p-7 sm:p-8",
          plan.featured ? "tone-glow border-transparent bg-card" : "bg-card/85",
        )}
      >
        {plan.featured ? <span aria-hidden className="conic-ring" /> : null}
        <div aria-hidden className="tone-wash pointer-events-none absolute inset-0" />
        <div className="relative flex h-full flex-col">
          <div className="flex items-center gap-3">
            <h3 className="font-display text-2xl">{plan.name}</h3>
            {plan.featured ? <Badge>Most chosen</Badge> : null}
          </div>

          <p className="pt-5">
            <span className="font-display text-5xl tracking-tight">{plan.price}</span>
            {plan.cadence ? (
              <span className="block pt-1 text-sm text-muted-foreground">
                {plan.cadence}
              </span>
            ) : null}
          </p>

          <p className="pt-4 text-pretty text-muted-foreground">{plan.summary}</p>

          <div className="pt-6">
            <Button
              asChild
              size="lg"
              className="w-full"
              variant={plan.featured ? "default" : "outline"}
            >
              <a href={plan.cta.href}>{plan.cta.label}</a>
            </Button>
          </div>

          <ul className="space-y-3 pt-7 text-sm">
            {plan.includes.map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span
                  aria-hidden
                  className="tone-chip mt-px flex size-5 shrink-0 items-center justify-center rounded-full"
                >
                  <Check size={12} weight="bold" />
                </span>
                <span className="text-pretty">{item}</span>
              </li>
            ))}
            {(plan.excludes ?? []).map((item) => (
              <li key={item} className="flex items-start gap-3 text-muted-foreground">
                <span
                  aria-hidden
                  className="mt-px flex size-5 shrink-0 items-center justify-center"
                >
                  <Minus size={14} weight={ICON_WEIGHT} />
                </span>
                <span className="text-pretty">
                  {item}
                  <span className="sr-only">, not included</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </SpotlightCard>
    </StaggerItem>
  );
}
