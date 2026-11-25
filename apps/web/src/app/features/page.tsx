import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Certificate,
  ChartBar,
  ClipboardText,
  GraduationCap,
  Medal,
  NotePencil,
  Path,
  PencilRuler,
  Question,
  SlidersHorizontal,
  Student,
  UsersThree,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";

import { BrandMark } from "@corelearn/ui/components/brand";
import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

import { AudienceChip, FeatureTile } from "@/components/features/feature-tile";
import { FeatureOrbit } from "@/components/features/feature-orbit";
import { PhoneFrame, PhoneScreen } from "@/components/landing/phone/scrubbed-phone";
import {
  GradingQueue,
  LessonOutline,
  PublishChecklist,
  TeamProgress,
} from "@/components/landing/previews";
import { Magnetic } from "@/components/motion/magnetic";
import { Parallax } from "@/components/motion/parallax";
import { Reveal, Stagger } from "@/components/motion/reveal";
import { ScrollProgress } from "@/components/motion/scroll-progress";
import { SpotlightCard } from "@/components/motion/spotlight-card";
import { NightHero } from "@/components/site/night-hero";
import { getPricing } from "@/lib/get-pricing";
import { peopleInWords } from "@/lib/pricing";
import type { Tone } from "@/lib/tone";
import { signUpUrl } from "@/lib/site";

/** The close quotes the free plan staff set in the console; ask for it at most once a minute. */
export const revalidate = 60;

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

const AUDIENCES: { href: string; label: string; icon: PhosphorIcon; tone: Tone }[] = [
  { href: "#learner", label: "Learners", icon: Student, tone: "leaf" },
  { href: "#author", label: "Course authors", icon: PencilRuler, tone: "sky" },
  { href: "#admin", label: "Administrators", icon: ChartBar, tone: "violet" },
];

/**
 * The features, as three chapters: one per person who uses CoreLearn, each in
 * its own colour and its own layout, after a night opening where everything
 * the product does orbits the mark.
 */
export default async function FeaturesPage() {
  const { freeUpTo } = await getPricing();
  return (
    <div className="overflow-x-clip">
      <ScrollProgress />
      <NightHero
        id="features-heading"
        eyebrow="Features"
        lines={["What it", "actually does"]}
        accentLine={1}
        body="Three people use a learning platform, and they want different things from it. Here is what each one gets."
        actions={
          <ul className="flex flex-wrap gap-3">
            {AUDIENCES.map((audience) => {
              const Icon = audience.icon;
              return (
                <li key={audience.href} data-tone={audience.tone}>
                  <a
                    href={audience.href}
                    className="group inline-flex items-center gap-2.5 rounded-full border border-border bg-card/50 py-2 pr-4 pl-2 text-sm font-medium backdrop-blur transition-colors duration-200 hover:border-(--tone)"
                  >
                    <span className="tone-chip flex size-8 items-center justify-center rounded-full">
                      <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
                    </span>
                    {audience.label}
                    <ArrowRight
                      size={14}
                      weight={ICON_WEIGHT}
                      aria-hidden
                      className="transition-transform duration-200 group-hover:translate-y-0.5 group-hover:rotate-90"
                    />
                  </a>
                </li>
              );
            })}
          </ul>
        }
        visual={<FeatureOrbit />}
      />

      <Learners />
      <Authors />
      <Admins />
      <Closing freeUpTo={freeUpTo} />
    </div>
  );
}

/** For the person taking it: a sticky phone beside a wall of cards. */
function Learners() {
  return (
    <section
      id="learner"
      data-tone="leaf"
      aria-labelledby="learner-heading"
      className="relative scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28"
    >
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <Reveal>
            <AudienceChip icon={GraduationCap}>For the person taking it</AudienceChip>
            <h2
              id="learner-heading"
              className="pt-5 font-display text-4xl text-balance sm:text-5xl"
            >
              Designed to be finished on a phone, in the gaps
            </h2>
            <p className="max-w-reading pt-5 text-lg text-pretty text-muted-foreground">
              Every learner screen is designed at phone width first, because the people
              who most need workplace training are rarely at a desk.
            </p>
          </Reveal>
          <Parallax speed={0.18} className="hidden pt-12 lg:block">
            <div aria-hidden className="relative mx-auto w-60 rotate-[-4deg]">
              <div className="absolute -inset-10 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--tone)_30%,transparent),transparent)] blur-2xl" />
              <PhoneFrame>
                <PhoneScreen frame={80} />
              </PhoneFrame>
            </div>
          </Parallax>
        </div>

        <Stagger as="ul" className="grid gap-4 sm:grid-cols-2">
          <FeatureTile icon={VideoCamera} title="A player that remembers">
            Video resumes to the exact second and keeps your playback speed. The
            transcript is clickable: tap a line and the video jumps there.
          </FeatureTile>
          <FeatureTile icon={NotePencil} title="Notes with timestamps" tone="sky">
            Press N in any lesson. On a video it saves the moment you were at, so the note
            links back to 1:35 rather than to the lesson.
          </FeatureTile>
          <FeatureTile icon={Question} title="Quizzes, seven ways" tone="violet">
            Multiple choice, true or false, fill the blank, matching, put in order, and
            written answers a person marks. Timed or not, with instant feedback or held to
            the end.
          </FeatureTile>
          <FeatureTile icon={ClipboardText} title="Assignments with a thread" tone="teal">
            Hand in text or files, get feedback, and send it again. The note that asked
            for a revision stays readable after the work is replaced.
          </FeatureTile>
          <FeatureTile icon={Medal} title="Streaks by the week" tone="gold">
            Weekly, not daily. A daily streak punishes people for taking a weekend off,
            which is the wrong incentive for work training.
          </FeatureTile>
          <FeatureTile icon={Certificate} title="Certificates worth keeping" tone="gold">
            Print one, or send the check link. It shows the name, the course and the
            dates, and nothing else about the person is published.
          </FeatureTile>
        </Stagger>
      </div>
    </section>
  );
}

/** For the person building it: the builder itself, working, beside three cards. */
function Authors() {
  return (
    <section
      id="author"
      data-tone="sky"
      aria-labelledby="author-heading"
      className="relative scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28"
    >
      <div
        aria-hidden
        className="tone-wash pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,#000_20%,#000_80%,transparent)]"
      />
      <div className="relative mx-auto max-w-7xl">
        <Reveal className="max-w-3xl pb-14">
          <AudienceChip icon={PencilRuler}>For the person building it</AudienceChip>
          <h2
            id="author-heading"
            className="pt-5 font-display text-4xl text-balance sm:text-5xl"
          >
            A builder that tells you what is missing
          </h2>
          <p className="max-w-reading pt-5 text-lg text-pretty text-muted-foreground">
            You should not find out a course was half-finished from the learner who got
            stuck in it.
          </p>
        </Reveal>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Reveal y={40}>
            <SpotlightCard tone="sky" className="grid gap-8 p-6 sm:p-8 md:grid-cols-2">
              <div aria-hidden>
                <p className="tone-text pb-4 text-sm font-medium">
                  The outline, as you arrange it
                </p>
                <LessonOutline />
              </div>
              <div aria-hidden>
                <p className="tone-text pb-4 text-sm font-medium">
                  What stands between it and publishing
                </p>
                <PublishChecklist />
              </div>
            </SpotlightCard>
          </Reveal>

          <Stagger as="ul" className="grid gap-5">
            <FeatureTile
              icon={SlidersHorizontal}
              title="Drag, or use the menu"
              tone="sky"
            >
              Reorder lessons inside a section and between sections by dragging, and every
              drag has a keyboard equivalent, because a builder you can only use with a
              mouse is not finished.
            </FeatureTile>
            <FeatureTile icon={ClipboardText} title="A publish checklist" tone="sky">
              An empty section, a quiz with no questions, a lesson nobody has written yet:
              each one blocks publishing and says which lesson it means.
            </FeatureTile>
            <FeatureTile icon={Path} title="Paths, not just courses" tone="teal">
              String courses into a route: everything a new starter needs, in the order to
              take it, with one certificate at the end.
            </FeatureTile>
          </Stagger>
        </div>
      </div>
    </section>
  );
}

/** For the person running it: one big working dashboard tile and two beside it. */
function Admins() {
  return (
    <section
      id="admin"
      data-tone="violet"
      aria-labelledby="admin-heading"
      className="relative scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28"
    >
      <div className="mx-auto max-w-7xl">
        <Reveal className="max-w-3xl pb-14">
          <AudienceChip icon={ChartBar}>For the person running it</AudienceChip>
          <h2
            id="admin-heading"
            className="pt-5 font-display text-4xl text-balance sm:text-5xl"
          >
            Answers, not a query builder
          </h2>
          <p className="max-w-reading pt-5 text-lg text-pretty text-muted-foreground">
            The questions an administrator actually gets asked are: who is overdue, what
            is waiting on me, and can I have that as a spreadsheet.
          </p>
        </Reveal>

        <Stagger as="ul" className="grid gap-5 lg:grid-cols-3">
          <li className="lg:col-span-2 lg:row-span-2">
            <Reveal y={40} className="h-full">
              <SpotlightCard
                tone="violet"
                tilt
                className="tone-wash flex flex-col gap-8 p-6 sm:p-9"
              >
                <div>
                  <span
                    aria-hidden
                    className="tone-chip tone-glow flex size-11 items-center justify-center rounded-full"
                  >
                    <ChartBar size={22} weight={ICON_WEIGHT} />
                  </span>
                  <h3 className="pt-4 font-display text-2xl sm:text-3xl">
                    A dashboard with verbs
                  </h3>
                  <p className="max-w-reading pt-2 text-pretty text-muted-foreground">
                    Every number on it comes with the thing to do about it. Ten learners
                    overdue, and a button that goes to them.
                  </p>
                </div>
                <div className="mt-auto rounded-card border border-border bg-background/60 p-5">
                  <TeamProgress />
                </div>
              </SpotlightCard>
            </Reveal>
          </li>
          <FeatureTile icon={UsersThree} title="Groups that do the work" tone="teal">
            A group is a set of people and the courses everyone in it takes. Add a course
            to the group and the people already in it get it too.
          </FeatureTile>
          <li>
            <Reveal y={40} className="h-full">
              <SpotlightCard
                tone="violet"
                tilt
                className="flex flex-col gap-4 p-6 sm:p-7"
              >
                <span
                  aria-hidden
                  className="tone-chip tone-glow flex size-11 items-center justify-center rounded-full"
                >
                  <ClipboardText size={22} weight={ICON_WEIGHT} />
                </span>
                <h3 className="font-display text-lg sm:text-xl">A grading queue</h3>
                <p className="text-pretty text-muted-foreground">
                  Oldest first, so nobody waits at the top of the list forever. Mark it or
                  send it back, with the feedback attached either way.
                </p>
                <GradingQueue />
              </SpotlightCard>
            </Reveal>
          </li>
        </Stagger>
      </div>
    </section>
  );
}

function Closing({ freeUpTo }: { freeUpTo: number }) {
  return (
    <section
      aria-labelledby="features-cta-heading"
      className="px-4 pt-6 pb-24 sm:px-6 sm:pb-32"
    >
      <Reveal y={50}>
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-hero bg-card px-8 py-14 text-center shadow-overlay sm:px-14 sm:py-20">
          <span aria-hidden className="conic-ring" />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_15%_0%,color-mix(in_oklab,var(--chart-2)_14%,transparent),transparent),radial-gradient(60%_80%_at_85%_100%,color-mix(in_oklab,var(--chart-4)_14%,transparent),transparent),radial-gradient(50%_60%_at_50%_50%,color-mix(in_oklab,var(--primary)_10%,transparent),transparent)]"
          />
          <div className="relative flex flex-col items-center">
            <BrandMark size={64} />
            <h2
              id="features-cta-heading"
              className="pt-6 font-display text-3xl text-balance sm:text-5xl"
            >
              The quickest way to judge it is to use it
            </h2>
            <p className="mx-auto max-w-reading pt-4 text-lg text-pretty text-muted-foreground">
              Free for up to {peopleInWords(freeUpTo)}, with no card and nothing to
              install.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-9">
              <Magnetic>
                <Button size="lg" asChild className="group">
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
              <Button size="lg" variant="outline" asChild>
                <Link href="/pricing">See the pricing</Link>
              </Button>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
