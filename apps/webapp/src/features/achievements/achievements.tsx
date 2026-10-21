"use client";

import Link from "next/link";
import { Trophy } from "@phosphor-icons/react/dist/ssr";
import { useGamification } from "@corelearn/api-client";
import type { PointsEvent } from "@corelearn/contracts";

import { BadgeMedal } from "@corelearn/ui/components/badge-medal";
import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { LevelProgress } from "@corelearn/ui/components/level-progress";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { PointsPill } from "@corelearn/ui/components/points-pill";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { StreakChip } from "@corelearn/ui/components/streak-chip";
import { WeeklyStreak } from "@corelearn/ui/components/weekly-streak";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import {
  formatCount,
  formatRelativeDay,
  formatShortDate,
} from "@corelearn/ui/lib/format";

import { HomeError } from "@/features/home/home-error";
import { BADGE_ICONS } from "@/features/achievements/badge-icons";

/** Plain English for why points landed. The API sends an enum and a sentence. */
const REASON_LABELS: Record<PointsEvent["reason"], string> = {
  UNIT_COMPLETED: "Lesson finished",
  COURSE_COMPLETED: "Course finished",
  QUIZ_PASSED: "Quiz passed",
  PERFECT_QUIZ: "Perfect quiz",
  STREAK_EXTENDED: "Streak kept up",
  BADGE_EARNED: "Badge earned",
  ASSIGNMENT_GRADED: "Assignment marked",
};

function AchievementsSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <Skeleton className="h-32 w-full rounded-card" />
      <div className="grid gap-4 sm:grid-cols-4">
        {[0, 1, 2, 3].map((card) => (
          <Skeleton key={card} className="h-32 w-full rounded-card" />
        ))}
      </div>
    </div>
  );
}

/**
 * Achievements.
 *
 * Ordered by what a learner can act on: where you are now, then the week you
 * are in the middle of, then badges, then where the points came from.
 *
 * Earned badges lead the grid. The locked ones are goals and stay fully
 * legible, but this is the page you open to see what you have done, and
 * putting the empty slots first would answer a question nobody came here with.
 */
export function Achievements() {
  const gamification = useGamification();

  if (gamification.isPending) {
    return (
      <>
        <PageHeader
          title="Achievements"
          description="Points, level, badges and your weekly streak."
        />
        <AchievementsSkeleton />
      </>
    );
  }

  if (gamification.error || !gamification.data) {
    return (
      <>
        <PageHeader title="Achievements" />
        <HomeError
          error={gamification.error ?? new Error("Nothing came back.")}
          onRetry={() => void gamification.refetch()}
          title="Your achievements could not load"
        />
      </>
    );
  }

  const data = gamification.data;
  const earned = data.badges.filter((entry) => entry.earnedAt !== null);
  const locked = data.badges.filter((entry) => entry.earnedAt === null);
  const ordered = [...earned, ...locked];

  return (
    <>
      <PageHeader
        title="Achievements"
        description="Points, level, badges and your weekly streak."
        actions={
          <Button variant="outline" asChild>
            <Link href="/leaderboard">
              <Trophy weight={ICON_WEIGHT} aria-hidden />
              See the leaderboard
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="level-heading"
          className="rounded-card border border-border bg-card p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
            <h2 id="level-heading" className="font-medium">
              Where you are
            </h2>
            <PointsPill points={data.points} />
          </div>

          <LevelProgress
            level={data.level.number}
            levelName={data.level.name}
            points={data.points}
            levelStartPoints={data.level.pointsRequired}
            {...(data.nextLevel
              ? {
                  nextLevelPoints: data.nextLevel.pointsRequired,
                  nextLevelName: data.nextLevel.name,
                }
              : {})}
          />
        </section>

        <section
          aria-labelledby="streak-heading"
          className="rounded-card border border-border bg-card p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
            <h2 id="streak-heading" className="font-medium">
              Your streak
            </h2>
            <StreakChip
              weeks={data.streak.weeks}
              freezeAvailable={data.streak.freezeAvailable}
            />
          </div>

          <WeeklyStreak weeks={data.streak.history} />

          <p className="pt-4 text-sm text-pretty text-muted-foreground">
            {data.streak.freezeAvailable
              ? "A freeze is available, so one quiet week will not break the run."
              : "You have used your freeze. A quiet week now resets the run."}
          </p>
        </section>
      </div>

      <section aria-labelledby="badges-heading" className="pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-4">
          <h2 id="badges-heading" className="font-display text-xl">
            Badges
          </h2>
          <p className="text-sm text-muted-foreground">
            {earned.length} of {data.badges.length} earned
          </p>
        </div>

        {data.badges.length === 0 ? (
          <EmptyState
            size="sm"
            illustration={<NoCoursesIllustration size={72} />}
            title="No badges set up yet"
            body="Your organisation has not created any badges. Points and levels still count."
          />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ordered.map((entry) => (
              <li key={entry.badge.id}>
                <BadgeMedal
                  name={entry.badge.name}
                  criteria={entry.badge.criteria}
                  earned={entry.earnedAt !== null}
                  icon={BADGE_ICONS[entry.badge.iconKey]}
                  {...(entry.earnedAt
                    ? { earnedOn: `Earned ${formatShortDate(new Date(entry.earnedAt))}` }
                    : {})}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="points-heading" className="pt-8">
        <h2 id="points-heading" className="pb-4 font-display text-xl">
          Where your points came from
        </h2>

        {data.recentEvents.length === 0 ? (
          <EmptyState
            size="sm"
            illustration={<NoCoursesIllustration size={72} />}
            title="No points yet"
            body="Finish a lesson and the first ones land here."
            action={
              <Button asChild>
                <Link href="/learning">Pick something up</Link>
              </Button>
            }
          />
        ) : (
          <ul className="max-w-2xl divide-y divide-border rounded-card border border-border bg-card">
            {data.recentEvents.map((event) => (
              <li key={event.id} className="flex items-center gap-4 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-pretty">{event.description}</p>
                  <p className="text-sm text-muted-foreground">
                    {REASON_LABELS[event.reason]} ·{" "}
                    {formatRelativeDay(new Date(event.createdAt))}
                  </p>
                </div>
                <PointsPill points={event.amount} delta size="sm" />
              </li>
            ))}
          </ul>
        )}

        <p className="pt-3 text-sm text-muted-foreground">
          {formatCount(data.points)} points in total.
        </p>
      </section>
    </>
  );
}
