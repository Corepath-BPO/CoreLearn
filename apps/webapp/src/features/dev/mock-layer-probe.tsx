"use client";

import type { ReactNode } from "react";
import { CheckCircle, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import {
  useAdminDashboard,
  useGamification,
  useLearnerHome,
  useMyLearning,
  useNotifications,
  useSession,
} from "@corelearn/api-client";

import { CourseCard } from "@corelearn/ui/components/course-card";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { GoalRing } from "@corelearn/ui/components/goal-ring";
import { PointsPill } from "@corelearn/ui/components/points-pill";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { StreakChip } from "@corelearn/ui/components/streak-chip";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { formatCount } from "@corelearn/ui/lib/format";

/**
 * A live probe of the data layer.
 *
 * This is not a screen — the real ones start in M3. It exists so the mock
 * layer can be exercised: every panel is its own query, so switching persona
 * or forcing a failure shows exactly which parts of a page would react.
 */

function Panel({
  title,
  isLoading,
  error,
  isEmpty,
  emptyLabel,
  emptyBody,
  children,
}: {
  title: string;
  isLoading: boolean;
  error: Error | null;
  isEmpty?: boolean;
  emptyLabel?: string;
  emptyBody?: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-card border border-border bg-card p-5">
      <p className="pb-3 font-mono text-xs text-muted-foreground">{title}</p>

      {isLoading ? (
        <div className="space-y-2" aria-busy>
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      ) : error ? (
        <div className="flex items-start gap-2 text-sm text-destructive" role="alert">
          <WarningCircle
            size={18}
            weight="bold"
            aria-hidden
            className="mt-0.5 shrink-0"
          />
          <span>{error.message}</span>
        </div>
      ) : isEmpty ? (
        <EmptyState
          size="sm"
          illustration={<NoCoursesIllustration size={64} />}
          title={emptyLabel ?? "Nothing here yet"}
          body={
            emptyBody ?? "Switch empty mode off in the toolbar to see the seeded data."
          }
        />
      ) : (
        children
      )}
    </div>
  );
}

export function MockLayerProbe() {
  const session = useSession();
  const home = useLearnerHome();
  const learning = useMyLearning();
  const gamification = useGamification();
  const notifications = useNotifications();
  const dashboard = useAdminDashboard();

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Panel title="useSession()" isLoading={session.isPending} error={session.error}>
        {session.data ? (
          <div className="space-y-2 text-sm">
            <p className="font-medium">
              {session.data.user.firstName} {session.data.user.lastName}
            </p>
            <p className="text-muted-foreground">
              {session.data.user.role} · {session.data.tenant.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {session.data.permissions.length} permissions ·{" "}
              {session.data.canViewAsLearner ? "can view as learner" : "learner only"}
            </p>
          </div>
        ) : null}
      </Panel>

      <Panel
        title="useGamification()"
        isLoading={gamification.isPending}
        error={gamification.error}
      >
        {gamification.data ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <PointsPill points={gamification.data.points} size="sm" />
              <StreakChip
                weeks={gamification.data.streak.weeks}
                size="sm"
                freezeAvailable={gamification.data.streak.freezeAvailable}
              />
            </div>
            <p className="text-sm">
              Level {gamification.data.level.number} · {gamification.data.level.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {gamification.data.badges.filter((b) => b.earnedAt !== null).length} of{" "}
              {gamification.data.badges.length} badges earned
            </p>
          </div>
        ) : null}
      </Panel>

      <Panel
        title="useLearnerHome() — Continue card"
        isLoading={home.isPending}
        error={home.error}
        isEmpty={home.data?.continueLearning === null}
        emptyLabel={
          home.data?.isNewLearner ? "Nothing assigned yet" : "Nothing in progress"
        }
        emptyBody={
          home.data?.isNewLearner
            ? "This persona has no enrolments, which is what the learner welcome state is built for."
            : "Every assigned course is finished."
        }
      >
        {home.data?.continueLearning ? (
          <CourseCard
            variant="row"
            course={{
              title: home.data.continueLearning.course.title,
              category: home.data.continueLearning.course.category,
              minutesRemaining: home.data.continueLearning.enrollment.minutesRemaining,
              progressPercent: home.data.continueLearning.enrollment.progressPercent,
              due: home.data.continueLearning.enrollment.dueAt
                ? new Date(home.data.continueLearning.enrollment.dueAt)
                : null,
            }}
          />
        ) : null}
      </Panel>

      <Panel
        title="useLearnerHome() — this week"
        isLoading={home.isPending}
        error={home.error}
      >
        {home.data ? (
          <GoalRing
            minutesDone={home.data.weeklyGoal.minutesDone}
            minutesGoal={home.data.weeklyGoal.minutesGoal}
          />
        ) : null}
      </Panel>

      <Panel
        title="useMyLearning()"
        isLoading={learning.isPending}
        error={learning.error}
        isEmpty={learning.data?.items.length === 0}
        emptyLabel="No courses assigned yet"
      >
        <ul className="space-y-2">
          {learning.data?.items.slice(0, 5).map((item) => (
            <li
              key={item.enrollment.id}
              className="flex items-center justify-between gap-3 text-sm"
            >
              <span className="min-w-0 flex-1 truncate">{item.course.title}</span>
              <DueBadge
                due={item.enrollment.dueAt ? new Date(item.enrollment.dueAt) : null}
                completed={item.enrollment.status === "COMPLETED"}
              />
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="useNotifications()"
        isLoading={notifications.isPending}
        error={notifications.error}
        isEmpty={notifications.data?.length === 0}
        emptyLabel="No notifications"
      >
        <ul className="space-y-2.5">
          {notifications.data?.slice(0, 4).map((notification) => (
            <li key={notification.id} className="flex items-start gap-2 text-sm">
              {notification.readAt ? (
                <CheckCircle
                  size={14}
                  weight="fill"
                  aria-label="Read"
                  className="mt-1 shrink-0 text-muted-foreground"
                />
              ) : (
                <span
                  className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                  aria-label="Unread"
                />
              )}
              <span className="min-w-0">{notification.title}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="useAdminDashboard() — action cards"
        isLoading={dashboard.isPending}
        error={dashboard.error}
        isEmpty={dashboard.data?.actions.length === 0}
        emptyLabel="Nothing needs attention"
      >
        <ul className="space-y-2">
          {dashboard.data?.actions.map((action) => (
            <li key={action.kind} className="flex items-baseline gap-2 text-sm">
              <span className="font-display text-lg tabular-nums">
                {formatCount(action.count)}
              </span>
              <span className="text-muted-foreground">{action.label}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="useAdminDashboard() — reach"
        isLoading={dashboard.isPending}
        error={dashboard.error}
      >
        {dashboard.data ? (
          <div className="space-y-1.5 text-sm">
            <p>
              <span className="font-display text-2xl tabular-nums">
                {formatCount(dashboard.data.activeLearners30Days)}
              </span>{" "}
              <span className="text-muted-foreground">active in the last 30 days</span>
            </p>
            <p className="text-muted-foreground">
              of {formatCount(dashboard.data.totalLearners)} learners ·{" "}
              {dashboard.data.topCourses.length} courses with enrolments
            </p>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
