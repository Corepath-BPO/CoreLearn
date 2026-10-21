"use client";

import Link from "next/link";
import { useState } from "react";
import { EyeSlash, Trophy } from "@phosphor-icons/react/dist/ssr";
import { useLeaderboard, useSession, useUpdatePreferences } from "@corelearn/api-client";
import type { LeaderboardPeriod, LeaderboardScope } from "@corelearn/contracts";

import { Avatar, AvatarFallback, AvatarImage } from "@corelearn/ui/components/avatar";
import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { PointsPill } from "@corelearn/ui/components/points-pill";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { NoResultsIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { HomeError } from "@/features/home/home-error";

const SCOPES: { value: LeaderboardScope; label: string }[] = [
  { value: "GROUP", label: "My team" },
  { value: "ORGANIZATION", label: "Everyone" },
];

const PERIODS: { value: LeaderboardPeriod; label: string }[] = [
  { value: "WEEK", label: "This week" },
  { value: "MONTH", label: "This month" },
  { value: "ALL_TIME", label: "All time" },
];

/** Top three get a tint; everyone else gets a number. No trophies for fourth. */
const MEDAL_TINT: Record<number, string> = {
  1: "bg-reward text-reward-foreground",
  2: "bg-muted text-foreground",
  3: "bg-warning-soft text-warning-foreground",
};

function LeaderboardSkeleton() {
  return (
    <div className="max-w-2xl space-y-2" aria-busy>
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <Skeleton key={row} className="h-14 w-full rounded-card" />
      ))}
    </div>
  );
}

/**
 * The leaderboard.
 *
 * Opting out hides you from the board; it does not hide the board from you.
 * That is deliberate — the setting is about being ranked in front of
 * colleagues, not about being denied a page — and it is reversible from right
 * here rather than buried in settings.
 */
export function LeaderboardView() {
  const [scope, setScope] = useState<LeaderboardScope>("GROUP");
  const [period, setPeriod] = useState<LeaderboardPeriod>("MONTH");

  const leaderboard = useLeaderboard(scope, period);
  const session = useSession();
  const updatePreferences = useUpdatePreferences();

  const preferences = session.data?.user.preferences;
  const optedIn =
    leaderboard.data?.viewerOptedIn ?? preferences?.leaderboardOptIn ?? false;

  function toggleOptIn() {
    if (!preferences) return;
    updatePreferences.mutate({ ...preferences, leaderboardOptIn: !optedIn });
  }

  return (
    <>
      <PageHeader
        title="Leaderboard"
        description="Points earned by the people you work with."
        below={
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              label="Who to compare with"
              options={SCOPES}
              value={scope}
              onValueChange={setScope}
            />
            <SegmentedControl
              label="Over what period"
              options={PERIODS}
              value={period}
              onValueChange={setPeriod}
            />
          </div>
        }
      />

      {!optedIn ? (
        <div className="mb-6 flex max-w-2xl flex-wrap items-start gap-4 rounded-card border border-border bg-muted p-5">
          <EyeSlash
            size={22}
            weight={ICON_WEIGHT}
            aria-hidden
            className="mt-0.5 shrink-0 text-muted-foreground"
          />
          <div className="min-w-0 flex-1">
            <p className="font-medium">You are not on the board</p>
            <p className="max-w-reading pt-1 text-pretty text-muted-foreground">
              Your points still count towards your level and badges. Joining in only means
              colleagues can see your name and score here.
            </p>
          </div>
          <Button onClick={toggleOptIn} disabled={updatePreferences.isPending}>
            {updatePreferences.isPending ? "Saving…" : "Join the board"}
          </Button>
        </div>
      ) : null}

      {leaderboard.isPending ? (
        <LeaderboardSkeleton />
      ) : leaderboard.error ? (
        <HomeError
          error={leaderboard.error}
          onRetry={() => void leaderboard.refetch()}
          title="The leaderboard could not load"
        />
      ) : (leaderboard.data?.entries.length ?? 0) === 0 ? (
        <EmptyState
          illustration={<NoResultsIllustration />}
          title={
            scope === "GROUP"
              ? "Nobody on your team has scored yet"
              : "Nobody has scored in this period yet"
          }
          body={
            period === "WEEK"
              ? "The week is young. Finish a lesson and you will be first on the board."
              : "Points are awarded for finishing lessons, passing quizzes and keeping a streak."
          }
          action={
            <Button asChild>
              <Link href="/learning">Go to My learning</Link>
            </Button>
          }
        />
      ) : (
        <>
          <ol className="max-w-2xl divide-y divide-border rounded-card border border-border bg-card">
            {(leaderboard.data?.entries ?? []).map((entry) => (
              <li
                key={entry.user.id}
                className={cn(
                  "flex items-center gap-4 px-4 py-3",
                  entry.isViewer && "bg-primary-soft",
                )}
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-medium tabular-nums",
                    MEDAL_TINT[entry.rank] ?? "text-muted-foreground",
                  )}
                >
                  {entry.rank}
                  <span className="sr-only">
                    {entry.rank === 1
                      ? "st place"
                      : entry.rank === 2
                        ? "nd place"
                        : entry.rank === 3
                          ? "rd place"
                          : "th place"}
                  </span>
                </span>

                <Avatar className="size-8 shrink-0">
                  {entry.user.avatarUrl ? (
                    <AvatarImage src={entry.user.avatarUrl} alt="" />
                  ) : null}
                  <AvatarFallback className="bg-primary-soft text-xs text-primary-soft-foreground">
                    {entry.user.firstName.charAt(0)}
                    {entry.user.lastName.charAt(0)}
                  </AvatarFallback>
                </Avatar>

                {/* The name truncates; the marker must not. On a phone the
                    name runs out of room first, and a tinted row is colour
                    doing the work on its own. */}
                <p className="flex min-w-0 flex-1 items-baseline gap-2 font-medium">
                  <span className="truncate">
                    {entry.user.firstName} {entry.user.lastName}
                  </span>
                  {entry.isViewer ? (
                    <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                      You
                    </span>
                  ) : null}
                </p>

                <PointsPill points={entry.points} size="sm" />
              </li>
            ))}
          </ol>

          {optedIn ? (
            <div className="flex max-w-2xl flex-wrap items-center justify-between gap-3 pt-4">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Trophy size={16} weight={ICON_WEIGHT} aria-hidden />
                {leaderboard.data?.viewerRank
                  ? `You are ${String(leaderboard.data.viewerRank)} of ${String(leaderboard.data.entries.length)}.`
                  : "You have not scored in this period yet."}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleOptIn}
                disabled={updatePreferences.isPending}
              >
                {updatePreferences.isPending ? "Saving…" : "Take me off the board"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
