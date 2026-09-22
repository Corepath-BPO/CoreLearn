import Link from "next/link";
import {
  ArrowRight,
  Certificate,
  ChartBar,
  ClipboardText,
  DeviceMobile,
  Question,
  Users,
} from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { FeatureCard, Section, SectionHeading } from "@/components/marketing";
import { signUpUrl } from "@/lib/site";

const STEPS = [
  {
    title: "Build the course",
    body: "Sections and lessons, dragged into the order you want. Video, reading, PDFs, audio, quizzes and assignments — and a checklist that tells you what is missing before you publish.",
  },
  {
    title: "Enrol your team",
    body: "Pick people, or put them in a group that enrols everyone who joins it. Set a due date once and it follows each person from the day they are added.",
  },
  {
    title: "See who is on track",
    body: "Completion by course and by person, who is overdue, and what is waiting to be marked. Export any of it when somebody asks for the numbers.",
  },
];

export default function LandingPage() {
  return (
    <>
      <Section className="pt-14 pb-12 sm:pt-20 sm:pb-16">
        <div className="max-w-3xl">
          <p className="pb-4 text-sm font-medium text-primary-strong">
            Workplace learning, without the admin
          </p>
          <h1 className="font-display text-4xl text-balance sm:text-5xl lg:text-6xl">
            Training people actually finish.
          </h1>
          <p className="max-w-reading pt-6 text-lg text-pretty text-muted-foreground sm:text-xl">
            Most compliance training gets opened, skimmed and forgotten. CoreLearn
            is built the other way round: every screen tells a learner how long is
            left and exactly what to do next.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-8">
            <Button size="lg" asChild>
              <a href={signUpUrl}>
                Start free
                <ArrowRight weight={ICON_WEIGHT} aria-hidden />
              </a>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/features">See what it does</Link>
            </Button>
          </div>

          <p className="pt-5 text-sm text-muted-foreground">
            Free for up to 10 people. No card, and nothing to install.
          </p>
        </div>
      </Section>

      <Section tone="muted" labelledBy="problem-heading">
        <SectionHeading
          id="problem-heading"
          eyebrow="The problem"
          title="Nobody abandons a course because it was too short"
          body="They abandon it because they opened it on a Tuesday, could not tell how much was left, and never found a good moment to come back."
        />

        <div className="grid gap-6 md:grid-cols-3">
          <FeatureCard
            icon={<DeviceMobile size={22} weight={ICON_WEIGHT} />}
            title="Time, not percentages"
          >
            &ldquo;12 min left&rdquo; is a decision someone can make on a break.
            &ldquo;68% complete&rdquo; is a number they have to do arithmetic on.
          </FeatureCard>
          <FeatureCard
            icon={<ArrowRight size={22} weight={ICON_WEIGHT} />}
            title="One obvious next thing"
          >
            Home has exactly one loud card, and it names the lesson — never a grid
            of twelve equally-weighted options.
          </FeatureCard>
          <FeatureCard
            icon={<Certificate size={22} weight={ICON_WEIGHT} />}
            title="Something to show for it"
          >
            A certificate with a link anyone can check, and a reminder before it
            lapses rather than after.
          </FeatureCard>
        </div>
      </Section>

      <Section labelledBy="how-heading">
        <SectionHeading
          id="how-heading"
          eyebrow="How it works"
          title="Three things, in the order you would do them"
        />

        <ol className="grid gap-8 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <span
                aria-hidden
                className="flex size-10 items-center justify-center rounded-full bg-primary font-display text-lg text-primary-foreground"
              >
                {index + 1}
              </span>
              <h3 className="pt-4 font-display text-xl">
                <span className="sr-only">Step {index + 1}: </span>
                {step.title}
              </h3>
              <p className="max-w-reading pt-2 text-pretty text-muted-foreground">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </Section>

      <Section tone="muted" labelledBy="features-heading">
        <SectionHeading
          id="features-heading"
          eyebrow="What is in it"
          title="Everything a training programme needs, and not much else"
          body="No feature you have to be trained to use, and no module you pay for and never turn on."
        />

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <FeatureCard
            icon={<ClipboardText size={22} weight={ICON_WEIGHT} />}
            title="Seven kinds of lesson"
          >
            Video with a searchable transcript, reading, PDFs, audio, embedded
            pages, quizzes and assignments people hand in.
          </FeatureCard>
          <FeatureCard
            icon={<Question size={22} weight={ICON_WEIGHT} />}
            title="Quizzes worth taking"
          >
            Seven question types, instant feedback or held to the end, and
            &ldquo;retry the ones I missed&rdquo; so a second attempt is not a
            punishment.
          </FeatureCard>
          <FeatureCard
            icon={<Users size={22} weight={ICON_WEIGHT} />}
            title="Groups that enrol"
          >
            Put someone in Field Engineers and they get the safety course. Change
            what the group carries and everyone already in it gets it too.
          </FeatureCard>
          <FeatureCard
            icon={<Certificate size={22} weight={ICON_WEIGHT} />}
            title="Certificates that verify"
          >
            Every one has a public check link showing the name, the course and the
            dates — and nothing else about the person.
          </FeatureCard>
          <FeatureCard
            icon={<ChartBar size={22} weight={ICON_WEIGHT} />}
            title="Reporting you can hand over"
          >
            Completion by course and by person, over the period you pick, exported
            as a CSV that opens properly in Excel.
          </FeatureCard>
          <FeatureCard
            icon={<DeviceMobile size={22} weight={ICON_WEIGHT} />}
            title="Built for a phone first"
          >
            The people you most need to reach are rarely at a desk. Every learner
            screen is designed at phone width before anything else.
          </FeatureCard>
        </div>

        <div className="pt-10">
          <Button variant="outline" asChild>
            <Link href="/features">
              All the details
              <ArrowRight weight={ICON_WEIGHT} aria-hidden />
            </Link>
          </Button>
        </div>
      </Section>

      <Section labelledBy="pricing-teaser-heading">
        <div className="rounded-hero border border-border bg-card p-8 sm:p-12">
          <div className="max-w-reading">
            <h2
              id="pricing-teaser-heading"
              className="font-display text-3xl text-balance"
            >
              Priced per person, and free until you have ten
            </h2>
            <p className="pt-4 text-lg text-pretty text-muted-foreground">
              No setup fee, no minimum term, and no separate charge for the
              reporting. You pay for the people who are actually using it this
              month.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-8">
            <Button size="lg" asChild>
              <a href={signUpUrl}>Start free</a>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/pricing">
                See the pricing
                <ArrowRight weight={ICON_WEIGHT} aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}
