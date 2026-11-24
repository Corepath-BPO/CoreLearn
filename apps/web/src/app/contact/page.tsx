import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Lightning, ShieldCheck } from "@phosphor-icons/react/dist/ssr";

import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { ContactForm } from "@/components/contact-form";
import { RouteCards } from "@/components/contact/route-cards";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { ScrollProgress } from "@/components/motion/scroll-progress";
import { SpotlightCard } from "@/components/motion/spotlight-card";
import { NightHero } from "@/components/site/night-hero";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Ask about a demo, pricing, moving from another platform, or how CoreLearn handles your data.",
  openGraph: {
    title: "Contact · CoreLearn",
    description:
      "Ask about a demo, pricing, moving from another platform, or how CoreLearn handles your data.",
    url: "/contact",
  },
  alternates: { canonical: "/contact" },
};

/**
 * Contact: a short night opening with the ways to reach us fanned out like a
 * hand of cards, then the form, rising out of the dawn with what might be
 * quicker beside it.
 */
export default function ContactPage() {
  return (
    <div className="overflow-x-clip">
      <ScrollProgress />
      <NightHero
        id="contact-heading"
        eyebrow="Contact"
        lines={["Tell us what you", "are trying to do"]}
        accentLine={1}
        size="compact"
        body="The more you say about the shape of the problem (how many people, what they need to learn, and by when), the more useful the reply."
        visual={<RouteCards />}
      />

      <section
        aria-labelledby="form-heading"
        className="relative px-4 pb-24 sm:px-6 sm:pb-32"
      >
        <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-8">
          <Reveal y={50}>
            <div
              data-tone="leaf"
              className="focus-within:tone-glow relative overflow-hidden rounded-hero border border-border bg-card p-6 shadow-overlay transition-shadow duration-500 sm:p-10"
            >
              <div
                aria-hidden
                className="tone-wash pointer-events-none absolute inset-0 opacity-70"
              />
              <div className="relative">
                <h2
                  id="form-heading"
                  className="font-display text-3xl text-balance sm:text-4xl"
                >
                  Write to us
                </h2>
                <p className="max-w-reading pt-3 pb-8 text-pretty text-muted-foreground">
                  Fill this in and your email app opens with it ready to send, to a person
                  rather than a ticket queue.
                </p>
                <ContactForm />
              </div>
            </div>
          </Reveal>

          <Stagger className="grid content-start gap-5">
            <StaggerItem>
              <SpotlightCard tone="sky" tilt className="p-6 sm:p-7">
                <span
                  aria-hidden
                  className="tone-chip tone-glow flex size-11 items-center justify-center rounded-full"
                >
                  <Lightning size={22} weight={ICON_WEIGHT} />
                </span>
                <h2 className="pt-4 font-display text-xl">Might be quicker</h2>
                <p className="pt-2 text-pretty text-muted-foreground">
                  Most pricing questions are answered on the pricing page, and what the
                  product does is set out under features.
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-4">
                  <Link
                    href="/pricing"
                    className="tone-text group inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
                  >
                    Pricing
                    <ArrowRight
                      size={14}
                      weight={ICON_WEIGHT}
                      aria-hidden
                      className="transition-transform duration-200 group-hover:translate-x-1"
                    />
                  </Link>
                  <Link
                    href="/features"
                    className="tone-text group inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
                  >
                    Features
                    <ArrowRight
                      size={14}
                      weight={ICON_WEIGHT}
                      aria-hidden
                      className="transition-transform duration-200 group-hover:translate-x-1"
                    />
                  </Link>
                </div>
              </SpotlightCard>
            </StaggerItem>
            <StaggerItem>
              <SpotlightCard tone="violet" tilt className="p-6 sm:p-7">
                <span
                  aria-hidden
                  className="tone-chip tone-glow flex size-11 items-center justify-center rounded-full"
                >
                  <ShieldCheck size={22} weight={ICON_WEIGHT} />
                </span>
                <h2 className="pt-4 font-display text-xl">A security questionnaire?</h2>
                <p className="pt-2 text-pretty text-muted-foreground">
                  Say so, and we will send our current one straight back rather than fill
                  yours in twice.
                </p>
              </SpotlightCard>
            </StaggerItem>
          </Stagger>
        </div>
      </section>
    </div>
  );
}
