"use client";

import { ArrowRight } from "@phosphor-icons/react/dist/ssr";

import { BrandMark } from "@corelearn/ui/components/brand";
import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { FadeUp, SplitHeadline } from "@/components/motion/entrance";
import { Magnetic } from "@/components/motion/magnetic";
import { useSceneReady } from "@/components/story/story";
import { signUpUrl } from "@/lib/site";

/**
 * The opening. The words are on the left; on the right, thousands of points
 * fly in from the dark and settle into the CoreLearn mark, and part around
 * the cursor. On a narrow screen the mark sits above the words.
 *
 * Until the particle scene is up — and for good where WebGL is missing — the
 * flat mark holds its place.
 */
export function Hero() {
  const ready = useSceneReady();

  return (
    <section
      data-stage
      aria-labelledby="hero-heading"
      className="relative flex min-h-[100dvh] flex-col justify-end px-4 pt-16 pb-14 sm:px-6 lg:justify-center lg:pb-0"
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-[6%] left-1/2 w-[min(46vw,15rem)] -translate-x-1/2 transition-opacity duration-1000",
          "lg:top-1/2 lg:right-[9%] lg:left-auto lg:w-[min(30vw,26rem)] lg:translate-x-0 lg:-translate-y-1/2",
          ready ? "opacity-0" : "opacity-100",
        )}
      >
        <BrandMark size={256} className="h-auto w-full" />
      </div>

      <div className="relative mx-auto w-full max-w-7xl">
        <div className="max-w-2xl">
          <SplitHeadline
            id="hero-heading"
            lines={["Training people", "actually finish."]}
            accentLine={1}
            className="font-display text-[clamp(2.75rem,6.4vw,6rem)] leading-[0.98] tracking-[-0.035em]"
          />
          <FadeUp delay={0.5}>
            <p className="max-w-xl pt-7 text-lg text-pretty text-muted-foreground sm:text-xl">
              Courses that tell every learner how long is left and what to do next. So
              they come back, and finish.
            </p>
          </FadeUp>
          <FadeUp delay={0.65}>
            <div className="flex flex-wrap items-center gap-3 pt-9">
              <Magnetic>
                <Button
                  size="lg"
                  asChild
                  className="group shadow-[0_0_40px_-8px_color-mix(in_oklab,var(--primary)_70%,transparent)]"
                >
                  <a href={signUpUrl}>
                    Start free
                    <ArrowRight
                      weight={ICON_WEIGHT}
                      aria-hidden
                      className="transition-transform duration-200 group-hover:translate-x-1"
                    />
                  </a>
                </Button>
              </Magnetic>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="bg-background/40 backdrop-blur"
              >
                <a href="#story">Watch the story</a>
              </Button>
            </div>
          </FadeUp>
        </div>
      </div>
    </section>
  );
}
