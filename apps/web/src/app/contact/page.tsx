import type { Metadata } from "next";
import Link from "next/link";
import { Clock, EnvelopeSimple, Question } from "@phosphor-icons/react/dist/ssr";

import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { ContactForm } from "@/components/contact-form";
import { Section } from "@/components/marketing";
import { CONTACT_EMAIL, SALES_EMAIL } from "@/lib/site";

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

export default function ContactPage() {
  return (
    <Section>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <p className="pb-4 text-sm font-medium text-primary-strong">Contact</p>
          <h1 className="font-display text-4xl text-balance sm:text-5xl">
            Tell us what you are trying to do
          </h1>
          <p className="max-w-reading pt-5 pb-10 text-lg text-pretty text-muted-foreground">
            The more you say about the shape of the problem — how many people,
            what they need to learn, and by when — the more useful the reply.
          </p>

          <ContactForm />
        </div>

        <aside className="space-y-6">
          <div className="rounded-card border border-border bg-card p-6">
            <h2 className="flex items-center gap-2 font-medium">
              <EnvelopeSimple size={18} weight={ICON_WEIGHT} aria-hidden />
              Or just email us
            </h2>
            <ul className="space-y-3 pt-3 text-sm">
              <li>
                <span className="block text-muted-foreground">Anything at all</span>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {CONTACT_EMAIL}
                </a>
              </li>
              <li>
                <span className="block text-muted-foreground">
                  Procurement and security reviews
                </span>
                <a
                  href={`mailto:${SALES_EMAIL}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {SALES_EMAIL}
                </a>
              </li>
            </ul>
          </div>

          <div className="rounded-card border border-border bg-card p-6">
            <h2 className="flex items-center gap-2 font-medium">
              <Clock size={18} weight={ICON_WEIGHT} aria-hidden />
              When you will hear back
            </h2>
            <p className="pt-3 text-sm text-pretty text-muted-foreground">
              Within one working day, from a person. If it is a security
              questionnaire, say so and we will send the current one straight
              back rather than filling yours in twice.
            </p>
          </div>

          <div className="rounded-card border border-border bg-muted p-6">
            <h2 className="flex items-center gap-2 font-medium">
              <Question size={18} weight={ICON_WEIGHT} aria-hidden />
              Might be quicker
            </h2>
            <p className="pt-3 text-sm text-pretty text-muted-foreground">
              Most pricing questions are answered on the{" "}
              <Link
                href="/pricing"
                className="font-medium text-primary-strong underline-offset-4 hover:underline"
              >
                pricing page
              </Link>
              , and what the product does is set out under{" "}
              <Link
                href="/features"
                className="font-medium text-primary-strong underline-offset-4 hover:underline"
              >
                features
              </Link>
              .
            </p>
          </div>
        </aside>
      </div>
    </Section>
  );
}
