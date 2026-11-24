import type { ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";

import { FadeUp, SplitHeadline } from "@/components/motion/entrance";

/**
 * How every marketing page opens: at night, like the landing page's story.
 * A dark section with slow aurora light and falling stars, the headline
 * rising word by word, and a visual of the page's own beside it. Beneath, a
 * band fades the night into the light page the rest of the content sits on.
 *
 * `[data-night]` is what tells the header to go dark while it is over this.
 */
export function NightHero({
  id,
  eyebrow,
  lines,
  accentLine,
  body,
  actions,
  visual,
  size = "full",
  title = "short",
}: {
  id: string;
  eyebrow: string;
  lines: readonly string[];
  accentLine?: number;
  body: string;
  actions?: ReactNode;
  visual?: ReactNode;
  /** `full` fills the window; `compact` is for a page whose job starts just below. */
  size?: "full" | "compact";
  /** `long` steps the headline down a size, for one that runs to more words. */
  title?: "short" | "long";
}) {
  return (
    <>
      <section
        data-theme="dark"
        data-night
        aria-labelledby={id}
        className={cn(
          "relative isolate overflow-hidden bg-background px-4 pt-16 text-foreground sm:px-6",
          size === "full" ? "flex min-h-[92svh] items-center" : "pb-10",
        )}
      >
        {/* Both fade out toward the bottom, so the night meets the dawn band without a seam. */}
        <div
          aria-hidden
          className="aurora absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,#000_55%,transparent)]"
        />
        <div
          aria-hidden
          className="starfield absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,#000_60%,transparent)]"
        />

        <div className="mx-auto grid w-full max-w-7xl items-center gap-14 py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
          <div>
            <FadeUp>
              <p className="pb-5 text-sm font-medium text-primary-strong">{eyebrow}</p>
            </FadeUp>
            <SplitHeadline
              id={id}
              lines={lines}
              accentLine={accentLine}
              // Size before leading: tailwind-merge drops a line height that
              // comes before a font size, since font sizes set one of their own.
              className={cn(
                "font-display tracking-[-0.03em] text-balance",
                title === "short"
                  ? "text-[clamp(2.5rem,5.2vw,4.5rem)]"
                  : "text-[clamp(2.25rem,3.8vw,3.5rem)]",
                "leading-[1.02]",
              )}
            />
            <FadeUp delay={0.45}>
              <p className="max-w-xl pt-6 text-lg text-pretty text-muted-foreground sm:text-xl">
                {body}
              </p>
            </FadeUp>
            {actions ? (
              <FadeUp delay={0.6}>
                <div className="pt-9">{actions}</div>
              </FadeUp>
            ) : null}
          </div>
          {visual ? <div className="relative">{visual}</div> : null}
        </div>
      </section>
      {/* Overlaps the night by a pixel, so a fractional edge never shows a hairline of page through. */}
      <div
        aria-hidden
        className="from-night relative -mt-px h-28 bg-linear-to-b to-background"
      />
    </>
  );
}
