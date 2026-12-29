import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Certificate,
  ChartBar,
  ClipboardText,
  DeviceMobile,
  DownloadSimple,
  Infinity as Unlimited,
  Prohibit,
  Question,
  Receipt,
} from "@phosphor-icons/react/dist/ssr";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@corelearn/ui/components/accordion";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { ScrollProgress } from "@/components/motion/scroll-progress";
import { PlanCard, type Plan } from "@/components/pricing/plan-card";
import { PriceCalculator } from "@/components/pricing/price-calculator";
import { Marquee } from "@/components/site/marquee";
import { NightHero } from "@/components/site/night-hero";
import { getPricing } from "@/lib/get-pricing";
import { countInWords, formatDollars, peopleInWords, type Pricing } from "@/lib/pricing";
import type { Tone } from "@/lib/tone";
import { CONTACT_EMAIL, signUpUrl } from "@/lib/site";

/** The prices are the ones staff set in the console; ask for them at most once a minute. */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { teamPriceCents, freeUpTo } = await getPricing();
  const headline = `Free for up to ${freeUpTo.toLocaleString("en-US")} ${freeUpTo === 1 ? "person" : "people"}, then ${formatDollars(teamPriceCents)} per person per month.`;
  return {
    title: "Pricing",
    description: `${headline} No setup fee, no minimum term, and reporting is not an add-on.`,
    openGraph: {
      title: "Pricing · CoreLearn",
      description: `${headline} No setup fee and no minimum term.`,
      url: "/pricing",
    },
    alternates: { canonical: "/pricing" },
  };
}

const plansFor = ({ teamPriceCents, freeUpTo }: Pricing): Plan[] => [
  {
    name: "Free",
    price: "$0",
    summary: "For a small team, or for finding out whether this suits you.",
    cta: { label: "Start free", href: signUpUrl },
    tone: "teal",
    includes: [
      `Up to ${freeUpTo.toLocaleString("en-US")} ${freeUpTo === 1 ? "person" : "people"}`,
      "Unlimited courses and lessons",
      "Quizzes and assignments",
      "Certificates with public verification",
      "Completion reporting and CSV export",
    ],
    excludes: ["Learning paths", "Single sign-on"],
  },
  {
    name: "Team",
    price: formatDollars(teamPriceCents),
    cadence: "per person, per month",
    summary:
      "For an organisation running compliance training that somebody has to sign off.",
    cta: { label: "Start free", href: signUpUrl },
    featured: true,
    tone: "leaf",
    includes: [
      "Everything in Free",
      "Unlimited people",
      "Learning paths",
      "Groups with automatic enrolment",
      "Badges, levels and leaderboards",
      "Email support, answered within a day",
    ],
  },
  {
    name: "Business",
    // A typographic apostrophe, to match the prose everywhere else.
    price: "Let’s talk",
    summary: "For when procurement, your identity provider or your auditor has opinions.",
    cta: { label: "Email sales", href: `mailto:${CONTACT_EMAIL}` },
    tone: "violet",
    includes: [
      "Everything in Team",
      "Single sign-on with your identity provider",
      "A named contact",
      "Data processing agreement and security review",
      "Annual invoicing",
    ],
  },
];

/** On every plan, the free one included. */
const ALWAYS: { icon: PhosphorIcon; label: string; tone: Tone }[] = [
  { icon: Unlimited, label: "Unlimited courses and lessons", tone: "leaf" },
  { icon: Question, label: "Quizzes and assignments", tone: "violet" },
  { icon: Certificate, label: "Certificates that verify", tone: "gold" },
  { icon: ChartBar, label: "Completion reporting", tone: "sky" },
  { icon: DownloadSimple, label: "CSV export", tone: "teal" },
  { icon: DeviceMobile, label: "A player built for phones", tone: "leaf" },
  { icon: Prohibit, label: "No setup fee", tone: "sky" },
  { icon: Receipt, label: "No minimum term", tone: "violet" },
  { icon: ClipboardText, label: "Reporting is not an add-on", tone: "teal" },
];

const faqsFor = ({ freeUpTo }: Pricing) => [
  {
    question: "Who counts as a person I pay for?",
    answer:
      "Anyone with an active account in the month. Deactivate somebody when they leave and they stop counting from the next bill. You are never charged for a seat nobody is sitting in.",
  },
  {
    question: "Is reporting an extra?",
    answer:
      "No. Completion by course and by person, the overdue list and the CSV export are on every plan including the free one. Charging separately for the answers is how learning platforms end up bought and never used.",
  },
  {
    question: `What happens if we go over ${peopleInWords(freeUpTo)} on the free plan?`,
    answer:
      "Nothing breaks and nobody is locked out. You are told, and you move to Team when you are ready.",
  },
  {
    question: "Is there a minimum term?",
    answer:
      "No. It is monthly, and you can stop at the end of any month. Annual invoicing is available on Business because finance departments ask for it, not because we want to tie you in.",
  },
  {
    question: "Can we get our data out?",
    answer:
      "Any report exports to CSV from the screen you are looking at. A full export of courses, people and progress is part of the Business security review.",
  },
  {
    question: "Do you train our administrators?",
    answer:
      "There is nothing to train them on, which is the point. If a screen needs explaining, that is a problem with the screen.",
  },
];

/**
 * Pricing: a night opening where you can work out your own bill, the three
 * plans rising out of the dawn, everything every plan includes sliding past,
 * and the questions people ask.
 */
export default async function PricingPage() {
  const pricing = await getPricing();
  const plans = plansFor(pricing);
  const faqs = faqsFor(pricing);

  return (
    <div className="overflow-x-clip">
      <ScrollProgress />
      <NightHero
        id="pricing-heading"
        eyebrow="Pricing"
        lines={[
          "Per person, per month,",
          `and free until you have ${countInWords(pricing.freeUpTo)}`,
        ]}
        accentLine={1}
        title="long"
        body="No setup fee, no minimum term, and the reporting is not a separate line. Prices are in US dollars and exclude sales tax."
        visual={<PriceCalculator {...pricing} />}
      />

      <section
        aria-labelledby="plans-heading"
        className="relative px-4 pb-20 sm:px-6 sm:pb-28"
      >
        <h2 id="plans-heading" className="sr-only">
          Plans
        </h2>
        <Stagger
          as="ul"
          className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-3 lg:items-stretch"
        >
          {plans.map((plan) => (
            <PlanCard key={plan.name} plan={plan} />
          ))}
        </Stagger>
      </section>

      <section aria-labelledby="always-heading" className="pb-20 sm:pb-28">
        <Reveal className="mx-auto max-w-7xl px-4 pb-8 sm:px-6">
          <h2
            id="always-heading"
            className="font-display text-3xl text-balance sm:text-4xl"
          >
            On every plan, the free one included
          </h2>
        </Reveal>
        <Marquee
          label="Included on every plan"
          items={ALWAYS.map((item) => {
            const Icon = item.icon;
            return {
              key: item.label,
              content: (
                <span
                  data-tone={item.tone}
                  className="inline-flex items-center gap-3 rounded-full border border-border bg-card py-2 pr-5 pl-2 text-sm font-medium whitespace-nowrap"
                >
                  <span className="tone-chip flex size-8 items-center justify-center rounded-full">
                    <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
                  </span>
                  {item.label}
                </span>
              ),
            };
          })}
        />
      </section>

      <section
        data-tone="sky"
        aria-labelledby="faq-heading"
        className="relative px-4 pb-24 sm:px-6 sm:pb-32"
      >
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal className="lg:sticky lg:top-24 lg:self-start">
            <h2
              id="faq-heading"
              className="font-display text-4xl text-balance sm:text-5xl"
            >
              The questions people actually ask
            </h2>
            <p className="max-w-reading pt-5 text-lg text-pretty text-muted-foreground">
              Something else?{" "}
              <Link
                href="/contact"
                className="tone-text group inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
              >
                Ask us
                <ArrowRight
                  size={16}
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="transition-transform duration-200 group-hover:translate-x-1"
                />
              </Link>
            </p>
          </Reveal>

          <Accordion type="single" collapsible>
            <Stagger className="grid gap-3">
              {faqs.map((faq) => (
                <StaggerItem key={faq.question}>
                  <AccordionItem
                    value={faq.question}
                    className="rounded-card border border-border bg-card px-5 transition-colors duration-300 data-[state=open]:border-(--tone) data-[state=open]:bg-card"
                  >
                    <AccordionTrigger className="text-left font-display text-lg">
                      {faq.question}
                    </AccordionTrigger>
                    <AccordionContent className="max-w-reading text-pretty text-muted-foreground">
                      {faq.answer}
                    </AccordionContent>
                  </AccordionItem>
                </StaggerItem>
              ))}
            </Stagger>
          </Accordion>
        </div>
      </section>
    </div>
  );
}
