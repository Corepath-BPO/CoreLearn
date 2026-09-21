"use client";

import Link from "next/link";
import { ArrowRight, PlayCircle } from "@phosphor-icons/react/dist/ssr";
import type { EnrolledCourse } from "@corelearn/contracts";
import { useLearnerHome } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { CourseCard } from "@corelearn/ui/components/course-card";
import { GoalRing } from "@corelearn/ui/components/goal-ring";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { StreakChip } from "@corelearn/ui/components/streak-chip";
import { WeeklyStreak } from "@corelearn/ui/components/weekly-streak";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { HomeError } from "@/features/home/home-error";
import { WelcomeState } from "@/features/home/welcome-state";
import { toDate } from "@/lib/dates";

/**
 * Learner home.
 *
 * The page answers one question: what should I do next. The Continue card is
 * the only loud thing on it — everything below is deliberately quieter, which
 * is what makes the answer obvious rather than just present.
 */

function ContinueCard({ item }: { item: EnrolledCourse }) {
  const resumeHref = item.nextUnitId
    ? (`/learn/${item.course.slug}/${item.nextUnitId}` as const)
    : (`/courses/${item.course.slug}` as const);

  return (
    <CourseCard
      variant="hero"
      course={{
        title: item.course.title,
        category: item.course.category,
        progressPercent: item.enrollment.progressPercent,
        minutesRemaining: item.enrollment.minutesRemaining,
        due: toDate(item.enrollment.dueAt),
        ...(item.nextUnitTitle ? { nextUnitTitle: item.nextUnitTitle } : {}),
      }}
      action={
        <Button size="lg" asChild>
          <Link href={resumeHref}>
            <PlayCircle weight={ICON_WEIGHT} />
            {item.enrollment.progressPercent > 0 ? "Continue lesson" : "Start course"}
          </Link>
        </Button>
      }
    />
  );
}

function Row({
  title,
  href,
  linkLabel,
  children,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="pt-10">
      <div className="flex items-baseline justify-between gap-4 pb-4">
        <h2 className="font-display text-2xl">{title}</h2>
        {href && linkLabel ? (
          <Link
            href={href as never}
            className="text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
          >
            {linkLabel}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div aria-busy className="space-y-10">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Skeleton className="h-64 rounded-hero" />
        <Skeleton className="h-64 rounded-card" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-16 w-full rounded-card" />
        <Skeleton className="h-16 w-full rounded-card" />
      </div>
    </div>
  );
}

export function LearnerHome() {
  const home = useLearnerHome();

  if (home.isPending) return <HomeSkeleton />;
  if (home.error)
    return <HomeError error={home.error} onRetry={() => void home.refetch()} />;
  if (!home.data) return null;

  const { continueLearning, weeklyGoal, streak, dueSoon, inProgress, recommended } =
    home.data;

  if (home.data.isNewLearner) {
    return <WelcomeState recommended={recommended} />;
  }

  return (
    <div className="pb-4">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <h1 className="pb-4 font-display text-3xl">Pick up where you left off</h1>
          {continueLearning ? (
            <ContinueCard item={continueLearning} />
          ) : (
            <div className="rounded-hero border border-border bg-card p-8">
              <p className="font-display text-xl">Everything assigned is finished</p>
              <p className="mt-2 max-w-reading text-sm text-muted-foreground">
                Nothing is waiting on you. Browse the catalog if you want to pick up
                something new.
              </p>
              <Button className="mt-5" asChild>
                <Link href="/catalog">
                  Browse catalog
                  <ArrowRight weight={ICON_WEIGHT} />
                </Link>
              </Button>
            </div>
          )}
        </div>

        <aside className="rounded-card border border-border bg-card p-6">
          <h2 className="pb-5 font-display text-xl">This week</h2>
          <GoalRing
            minutesDone={weeklyGoal.minutesDone}
            minutesGoal={weeklyGoal.minutesGoal}
          />
          <div className="mt-6 border-t border-border pt-5">
            <div className="flex items-center justify-between gap-3 pb-4">
              <p className="text-sm font-medium">Streak</p>
              <StreakChip
                size="sm"
                weeks={streak.weeks}
                freezeAvailable={streak.freezeAvailable}
              />
            </div>
            <WeeklyStreak weeks={streak.history} />
          </div>
        </aside>
      </div>

      {dueSoon.length > 0 ? (
        <Row title="Due soon" href="/learning" linkLabel="See all">
          <ul className="space-y-2">
            {dueSoon.map((item) => (
              <li key={item.enrollment.id}>
                <CourseCard
                  variant="row"
                  course={{
                    title: item.course.title,
                    category: item.course.category,
                    minutesRemaining: item.enrollment.minutesRemaining,
                    due: toDate(item.enrollment.dueAt),
                    completed: item.enrollment.status === "COMPLETED",
                  }}
                  action={
                    <Button size="sm" variant="outline" asChild>
                      <Link
                        href={
                          item.nextUnitId
                            ? (`/learn/${item.course.slug}/${item.nextUnitId}` as const)
                            : (`/courses/${item.course.slug}` as const)
                        }
                      >
                        Resume
                      </Link>
                    </Button>
                  }
                />
              </li>
            ))}
          </ul>
        </Row>
      ) : null}

      {inProgress.length > 0 ? (
        <Row title="In progress" href="/learning" linkLabel="See all">
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {inProgress.map((item) => (
              <li key={item.enrollment.id}>
                <Link
                  href={`/courses/${item.course.slug}` as never}
                  className="block h-full rounded-card"
                >
                  <CourseCard
                    className="h-full"
                    course={{
                      title: item.course.title,
                      category: item.course.category,
                      totalMinutes: item.course.estimatedMinutes,
                      progressPercent: item.enrollment.progressPercent,
                      minutesRemaining: item.enrollment.minutesRemaining,
                      due: toDate(item.enrollment.dueAt),
                    }}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Row>
      ) : null}

      {recommended.length > 0 ? (
        <Row title="Recommended for you" href="/catalog" linkLabel="Browse catalog">
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recommended.map((course) => (
              <li key={course.id}>
                <Link
                  href={`/courses/${course.slug}` as never}
                  className="block h-full rounded-card"
                >
                  <CourseCard
                    className="h-full"
                    course={{
                      title: course.title,
                      category: course.category,
                      totalMinutes: course.estimatedMinutes,
                      due: null,
                    }}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Row>
      ) : null}
    </div>
  );
}
