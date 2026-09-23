import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Certificate,
  ChartBar,
  ClipboardText,
  Medal,
  NotePencil,
  Path,
  Question,
  SlidersHorizontal,
  UsersThree,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { FeatureCard, Section, SectionHeading } from "@/components/marketing";
import { signUpUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Features",
  description:
    "What CoreLearn does: seven lesson types, quizzes and assignments, groups that enrol, certificates that verify, and reporting you can export.",
  openGraph: {
    title: "Features · CoreLearn",
    description:
      "Seven lesson types, quizzes and assignments, groups that enrol, certificates that verify, and reporting you can export.",
    url: "/features",
  },
  alternates: { canonical: "/features" },
};

export default function FeaturesPage() {
  return (
    <>
      <Section className="pb-10">
        <div className="max-w-3xl">
          <p className="pb-4 text-sm font-medium text-primary-strong">Features</p>
          <h1 className="font-display text-4xl text-balance sm:text-5xl">
            What it actually does
          </h1>
          <p className="max-w-reading pt-5 text-lg text-pretty text-muted-foreground">
            Three audiences use a learning platform, and they want different
            things from it. Here is what each one gets.
          </p>
        </div>
      </Section>

      <Section tone="muted" labelledBy="learner-heading" className="pt-10">
        <SectionHeading
          id="learner-heading"
          eyebrow="For the person taking it"
          title="Designed to be finished on a phone, in the gaps"
          body="Every learner screen is designed at phone width first, because the people who most need workplace training are rarely at a desk."
        />

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <FeatureCard
            icon={<VideoCamera size={22} weight={ICON_WEIGHT} />}
            title="A player that remembers"
          >
            Video resumes to the exact second and keeps your playback speed. The
            transcript is clickable — tap a line and the video jumps there.
          </FeatureCard>
          <FeatureCard
            icon={<NotePencil size={22} weight={ICON_WEIGHT} />}
            title="Notes with timestamps"
          >
            Press N in any lesson. On a video it saves the moment you were at, so
            the note links back to 1:35 rather than to the lesson.
          </FeatureCard>
          <FeatureCard
            icon={<Question size={22} weight={ICON_WEIGHT} />}
            title="Quizzes, seven ways"
          >
            Multiple choice, true or false, fill the blank, matching, put in
            order, and written answers a person marks. Timed or not, with instant
            feedback or held to the end.
          </FeatureCard>
          <FeatureCard
            icon={<ClipboardText size={22} weight={ICON_WEIGHT} />}
            title="Assignments with a thread"
          >
            Hand in text or files, get feedback, and send it again. The note that
            asked for a revision stays readable after the work is replaced.
          </FeatureCard>
          <FeatureCard
            icon={<Medal size={22} weight={ICON_WEIGHT} />}
            title="Streaks by the week"
          >
            Weekly, not daily — a daily streak punishes people for taking a
            weekend off, which is the wrong incentive for work training.
          </FeatureCard>
          <FeatureCard
            icon={<Certificate size={22} weight={ICON_WEIGHT} />}
            title="Certificates worth keeping"
          >
            Print one, or send the check link. It shows the name, the course and
            the dates — nothing else about the person is published.
          </FeatureCard>
        </div>
      </Section>

      <Section labelledBy="author-heading">
        <SectionHeading
          id="author-heading"
          eyebrow="For the person building it"
          title="A builder that tells you what is missing"
          body="You should not find out a course was half-finished from the learner who got stuck in it."
        />

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <FeatureCard
            icon={<SlidersHorizontal size={22} weight={ICON_WEIGHT} />}
            title="Drag, or use the menu"
          >
            Reorder lessons inside a section and between sections by dragging —
            and every drag has a keyboard equivalent, because a builder you can
            only use with a mouse is not finished.
          </FeatureCard>
          <FeatureCard
            icon={<ClipboardText size={22} weight={ICON_WEIGHT} />}
            title="A publish checklist"
          >
            An empty section, a quiz with no questions, a lesson nobody has
            written yet — each one blocks publishing and says which lesson it
            means.
          </FeatureCard>
          <FeatureCard
            icon={<Path size={22} weight={ICON_WEIGHT} />}
            title="Paths, not just courses"
          >
            String courses into a route — everything a new starter needs, in the
            order to take it, with one certificate at the end.
          </FeatureCard>
        </div>
      </Section>

      <Section tone="muted" labelledBy="admin-heading">
        <SectionHeading
          id="admin-heading"
          eyebrow="For the person running it"
          title="Answers, not a query builder"
          body="The questions an administrator actually gets asked are: who is overdue, what is waiting on me, and can I have that as a spreadsheet."
        />

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <FeatureCard
            icon={<UsersThree size={22} weight={ICON_WEIGHT} />}
            title="Groups that do the work"
          >
            A group is a set of people and the courses everyone in it takes. Add
            a course to the group and the people already in it get it too.
          </FeatureCard>
          <FeatureCard
            icon={<ChartBar size={22} weight={ICON_WEIGHT} />}
            title="A dashboard with verbs"
          >
            Every number on it comes with the thing to do about it. Ten learners
            overdue, and a button that goes to them.
          </FeatureCard>
          <FeatureCard
            icon={<ClipboardText size={22} weight={ICON_WEIGHT} />}
            title="A grading queue"
          >
            Oldest first, so nobody waits at the top of the list forever. Mark it
            or send it back, with the feedback attached either way.
          </FeatureCard>
        </div>
      </Section>

      <Section labelledBy="features-cta-heading">
        <div className="rounded-hero border border-border bg-card p-8 text-center sm:p-12">
          <h2 id="features-cta-heading" className="font-display text-3xl text-balance">
            The quickest way to judge it is to use it
          </h2>
          <p className="mx-auto max-w-reading pt-4 text-lg text-pretty text-muted-foreground">
            Free for up to ten people, with no card and nothing to install.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-8">
            <Button size="lg" asChild>
              <a href={signUpUrl}>
                Start free
                <ArrowRight weight={ICON_WEIGHT} aria-hidden />
              </a>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/pricing">See the pricing</Link>
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}
