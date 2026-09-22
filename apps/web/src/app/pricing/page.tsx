import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Minus } from "@phosphor-icons/react/dist/ssr";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@corelearn/ui/components/accordion";
import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { Section, SectionHeading } from "@/components/marketing";
import { SALES_EMAIL, signUpUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Free for up to 10 people, then £4 per person per month. No setup fee, no minimum term, and reporting is not an add-on.",
  openGraph: {
    title: "Pricing · CoreLearn",
    description:
      "Free for up to 10 people, then £4 per person per month. No setup fee and no minimum term.",
    url: "/pricing",
  },
  alternates: { canonical: "/pricing" },
};

type Plan = {
  name: string;
  price: string;
  cadence?: string;
  summary: string;
  cta: { label: string; href: string };
  featured?: boolean;
  includes: string[];
  excludes?: string[];
};

const PLANS: Plan[] = [
  {
    name: "Free",
    price: "£0",
    summary: "For a small team, or for finding out whether this suits you.",
    cta: { label: "Start free", href: signUpUrl },
    includes: [
      "Up to 10 people",
      "Unlimited courses and lessons",
      "Quizzes and assignments",
      "Certificates with public verification",
      "Completion reporting and CSV export",
    ],
    excludes: ["Learning paths", "Single sign-on"],
  },
  {
    name: "Team",
    price: "£4",
    cadence: "per person, per month",
    summary:
      "For an organisation running compliance training that somebody has to sign off.",
    cta: { label: "Start free", href: signUpUrl },
    featured: true,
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
    summary:
      "For when procurement, your identity provider or your auditor has opinions.",
    cta: { label: "Email sales", href: `mailto:${SALES_EMAIL}` },
    includes: [
      "Everything in Team",
      "Single sign-on with your identity provider",
      "A named contact",
      "Data processing agreement and security review",
      "Annual invoicing",
    ],
  },
];

const FAQS = [
  {
    question: "Who counts as a person I pay for?",
    answer:
      "Anyone with an active account in the month. Deactivate somebody when they leave and they stop counting from the next bill — you are never charged for a seat nobody is sitting in.",
  },
  {
    question: "Is reporting an extra?",
    answer:
      "No. Completion by course and by person, the overdue list and the CSV export are on every plan including the free one. Charging separately for the answers is how learning platforms end up bought and never used.",
  },
  {
    question: "What happens if we go over ten people on the free plan?",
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

function PlanCard({ plan }: { plan: Plan }) {
  return (
    <div
      className={cn(
        "flex h-full flex-col rounded-card border bg-card p-6",
        plan.featured ? "border-primary shadow-raised" : "border-border",
      )}
    >
      <div className="flex items-center gap-3">
        <h3 className="font-display text-xl">{plan.name}</h3>
        {plan.featured ? <Badge>Most chosen</Badge> : null}
      </div>

      <p className="pt-4">
        <span className="font-display text-4xl">{plan.price}</span>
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
          className="w-full"
          variant={plan.featured ? "default" : "outline"}
        >
          <a href={plan.cta.href}>{plan.cta.label}</a>
        </Button>
      </div>

      <ul className="space-y-2.5 pt-6 text-sm">
        {plan.includes.map((item) => (
          <li key={item} className="flex items-start gap-2.5">
            <Check
              size={16}
              weight={ICON_WEIGHT}
              aria-hidden
              className="mt-0.5 shrink-0 text-primary-strong"
            />
            <span className="text-pretty">{item}</span>
          </li>
        ))}
        {(plan.excludes ?? []).map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-muted-foreground">
            <Minus
              size={16}
              weight={ICON_WEIGHT}
              aria-hidden
              className="mt-0.5 shrink-0"
            />
            <span className="text-pretty">
              {item}
              <span className="sr-only"> — not included</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PricingPage() {
  return (
    <>
      <Section className="pb-10">
        <div className="max-w-3xl">
          <p className="pb-4 text-sm font-medium text-primary-strong">Pricing</p>
          <h1 className="font-display text-4xl text-balance sm:text-5xl">
            Per person, per month, and free until you have ten
          </h1>
          <p className="max-w-reading pt-5 text-lg text-pretty text-muted-foreground">
            No setup fee, no minimum term, and the reporting is not a separate
            line. Prices exclude VAT.
          </p>
        </div>
      </Section>

      <Section className="pt-0 pb-16">
        <ul className="grid gap-6 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <li key={plan.name}>
              <PlanCard plan={plan} />
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="muted" labelledBy="faq-heading">
        <SectionHeading
          id="faq-heading"
          eyebrow="Questions"
          title="The ones people actually ask"
        />

        <Accordion type="single" collapsible className="max-w-3xl">
          {FAQS.map((faq) => (
            <AccordionItem key={faq.question} value={faq.question}>
              <AccordionTrigger className="text-left text-base">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="max-w-reading text-pretty text-muted-foreground">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <p className="pt-8 text-muted-foreground">
          Something else?{" "}
          <Link
            href="/contact"
            className="font-medium text-primary-strong underline-offset-4 hover:underline"
          >
            Ask us
            <ArrowRight
              size={14}
              weight={ICON_WEIGHT}
              aria-hidden
              className="ml-1 inline align-[-1px]"
            />
          </Link>
        </p>
      </Section>
    </>
  );
}
