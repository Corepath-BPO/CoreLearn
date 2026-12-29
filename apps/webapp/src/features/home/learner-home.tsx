"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, PlayCircle } from "@phosphor-icons/react/dist/ssr";
import type { EnrolledCourse, NextAction, TodoItem } from "@corelearn/contracts";
import { useLearnerHome, useMyCertificates, useMyLearning } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { CourseCard } from "@corelearn/ui/components/course-card";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { GoalRing } from "@corelearn/ui/components/goal-ring";
import { AllCaughtUpIllustration } from "@corelearn/ui/components/illustrations";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { StreakChip } from "@corelearn/ui/components/streak-chip";
import { WeeklyStreak } from "@corelearn/ui/components/weekly-streak";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { HomeError } from "@/features/home/home-error";
import { WelcomeState } from "@/features/home/welcome-state";
import { toDate } from "@/lib/dates";
import {
  NEXT_ACTION_LABELS,
  actionOf,
  expiredCourses,
  nextHref,
} from "@/lib/learner-next";

/**
 * Learner home.
 *
 * It answers one question: what should I do next. To do comes first, most
 * urgent at the top, and its first row is the large one (plan COR-5 §4
 * screen 1). This week and the streak sit beside it on a wide screen and
 * below it on a phone, because they are about how it is going, not what to do.
 */

type Tab = "TODO" | "IN_PROGRESS" | "COMPLETED" | "EXPIRED";

const TAB_LABELS: Record<Tab, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  EXPIRED: "Expired",
};

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

function daysUntil(iso: string, now: Date): number {
  return Math.max(0, Math.ceil((Date.parse(iso) - now.getTime()) / 86_400_000));
}

/**
 * The due date a row shows. A finished course to renew is past its due date
 * by definition, and the API still sends it: showing it would say "Overdue"
 * about work that is done. Its renewal note says what is due instead.
 */
function dueOf(item: TodoItem): Date | null {
  return item.nextAction === "RENEW" ? null : toDate(item.enrollment.dueAt);
}

function ActionLink({
  item,
  action,
  hero = false,
}: {
  item: EnrolledCourse;
  action: NextAction | "REVIEW";
  hero?: boolean;
}) {
  const label = action === "REVIEW" ? "Review" : NEXT_ACTION_LABELS[action];
  const href = nextHref(item, action, "home");
  return (
    <Button size={hero ? "lg" : "sm"} variant={hero ? "default" : "outline"} asChild>
      <Link href={href} aria-label={`${label}: ${item.course.title}`}>
        {hero ? <PlayCircle weight={ICON_WEIGHT} aria-hidden /> : null}
        {label}
      </Link>
    </Button>
  );
}

function TodoTab({ todo }: { todo: readonly TodoItem[] }) {
  const now = new Date();
  const [first, ...rest] = todo;

  if (!first) {
    return (
      <div className="rounded-hero border border-border bg-card">
        <EmptyState
          illustration={<AllCaughtUpIllustration size={88} />}
          title="Nothing to do right now"
          body="Everything assigned to you is finished. Browse the catalog if you want something new."
          action={
            <Button variant="outline" asChild>
              <Link href="/catalog">
                Browse catalog
                <ArrowRight weight={ICON_WEIGHT} />
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <CourseCard
        variant="hero"
        course={{
          title: first.course.title,
          category: first.course.category,
          progressPercent: first.enrollment.progressPercent,
          minutesRemaining: first.enrollment.minutesRemaining,
          due: dueOf(first),
          ...(first.nextAction === "RESUME" && first.nextUnitTitle
            ? { nextUnitTitle: first.nextUnitTitle }
            : {}),
        }}
        action={<ActionLink item={first} action={first.nextAction} hero />}
      />
      {first.renewBy ? (
        <RenewNote item={first} renewBy={first.renewBy} now={now} />
      ) : null}
      {rest.length > 0 ? (
        <ul className="space-y-2">
          {rest.map((item) => (
            <li key={item.enrollment.id}>
              <CourseCard
                variant="row"
                course={{
                  title: item.course.title,
                  category: item.course.category,
                  progressPercent: item.enrollment.progressPercent,
                  minutesRemaining: item.enrollment.minutesRemaining,
                  due: dueOf(item),
                }}
                action={
                  <div className="flex flex-col items-end gap-1">
                    <ActionLink item={item} action={item.nextAction} />
                    {item.renewBy ? (
                      <div className="hidden xl:block">
                        <RenewNote
                          item={item}
                          renewBy={item.renewBy}
                          now={now}
                          align="end"
                        />
                      </div>
                    ) : null}
                  </div>
                }
              />
              {/* Under the row until there is room beside its button: on a
                  phone it pushed the button off the screen. */}
              {item.renewBy ? (
                <div className="px-3 pt-1.5 pb-2 xl:hidden">
                  <RenewNote item={item} renewBy={item.renewBy} now={now} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * A certificate about to run out, said as what the learner has to do.
 *
 * A finished course cannot be taken again alone yet (DECISIONS 320): an
 * administrator reopens it. So a RENEW row says who to ask, and its button
 * only opens the course. One already reopened says to finish it.
 */
function RenewNote({
  item,
  renewBy,
  now,
  align = "start",
}: {
  item: TodoItem;
  renewBy: string;
  now: Date;
  align?: "start" | "end";
}) {
  const days = daysUntil(renewBy, now);
  const when =
    days === 0
      ? "Certificate expires today"
      : `Certificate expires in ${String(days)} ${days === 1 ? "day" : "days"}`;
  return (
    <div className={align === "end" ? "text-right" : undefined}>
      <p className="text-sm font-medium text-warning-foreground">
        Needs renewing · {when}
      </p>
      <p className="text-xs text-muted-foreground">
        {item.nextAction === "RENEW"
          ? "Ask your administrator to reopen the course."
          : "Finish it again before then to renew."}
      </p>
    </div>
  );
}

function CourseList({
  items,
  tab,
  expired,
}: {
  items: readonly EnrolledCourse[];
  tab: Exclude<Tab, "TODO">;
  expired: ReadonlyMap<string, Date>;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-hero border border-border bg-card">
        <EmptyState
          illustration={<AllCaughtUpIllustration size={88} />}
          title={
            tab === "EXPIRED"
              ? "No expired certificates"
              : tab === "COMPLETED"
                ? "Nothing finished yet"
                : "Nothing in progress"
          }
          body={
            tab === "EXPIRED"
              ? "When a certificate runs out, its course shows here. To earn it again, ask your administrator to reopen the course."
              : undefined
          }
        />
      </div>
    );
  }

  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const expiredOn = expired.get(item.course.id);
        return (
          <li key={item.enrollment.id}>
            <CourseCard
              variant="row"
              course={{
                title: item.course.title,
                category: item.course.category,
                progressPercent: item.enrollment.progressPercent,
                minutesRemaining: item.enrollment.minutesRemaining,
                due: tab === "IN_PROGRESS" ? toDate(item.enrollment.dueAt) : null,
                completed: tab === "COMPLETED",
              }}
              action={
                <div className="flex flex-col items-end gap-1">
                  <ActionLink
                    item={item}
                    action={tab === "EXPIRED" ? "RENEW" : actionOf(item)}
                  />
                  {expiredOn ? (
                    <p className="text-xs text-muted-foreground">
                      Certificate expired {DATE.format(expiredOn)}
                    </p>
                  ) : null}
                </div>
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

function HomeSkeleton() {
  return (
    <div aria-busy className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-64 rounded-hero" />
        <Skeleton className="h-16 w-full rounded-card" />
        <Skeleton className="h-16 w-full rounded-card" />
      </div>
      <Skeleton className="h-72 rounded-card lg:mt-14" />
    </div>
  );
}

export function LearnerHome() {
  const home = useLearnerHome();
  // For the other three tabs. Cached, and shared with My learning.
  const learning = useMyLearning();
  const certificates = useMyCertificates();
  const [tab, setTab] = useState<Tab>("TODO");

  const lists = useMemo(() => {
    const expired = expiredCourses(certificates.data ?? [], new Date());
    const all = learning.data?.items ?? [];
    const finished = all.filter((item) => item.enrollment.status === "COMPLETED");
    return {
      expired,
      IN_PROGRESS: all.filter(
        (item) =>
          item.enrollment.status === "IN_PROGRESS" ||
          item.enrollment.status === "OVERDUE",
      ),
      COMPLETED: finished.filter((item) => !expired.has(item.course.id)),
      EXPIRED: finished.filter((item) => expired.has(item.course.id)),
    };
  }, [certificates.data, learning.data]);

  if (home.isPending) return <HomeSkeleton />;
  if (home.error)
    return <HomeError error={home.error} onRetry={() => void home.refetch()} />;
  if (!home.data) return null;

  const { todo, weeklyGoal, streak, recommended } = home.data;

  if (home.data.isNewLearner) {
    return <WelcomeState recommended={recommended} />;
  }

  const listError = learning.error ?? certificates.error;
  const listsReady = learning.data !== undefined && certificates.data !== undefined;
  const options = (Object.keys(TAB_LABELS) as Tab[]).map((value) => ({
    value,
    label: TAB_LABELS[value],
    ...(value === "TODO"
      ? { count: todo.length }
      : listsReady
        ? { count: lists[value].length }
        : {}),
  }));

  return (
    <div className="grid gap-6 pb-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="todo-heading" className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          {/* Names what is shown, so it follows the tab. */}
          <h1 id="todo-heading" className="font-display text-3xl">
            {TAB_LABELS[tab]}
          </h1>
          <SegmentedControl
            label="Show"
            size="sm"
            className="flex-wrap"
            options={options}
            value={tab}
            onValueChange={setTab}
          />
        </div>

        {tab === "TODO" ? (
          <TodoTab todo={todo} />
        ) : listError ? (
          <HomeError
            error={listError}
            onRetry={() => {
              void learning.refetch();
              void certificates.refetch();
            }}
          />
        ) : !listsReady ? (
          <div aria-busy className="space-y-2">
            <Skeleton className="h-16 w-full rounded-card" />
            <Skeleton className="h-16 w-full rounded-card" />
          </div>
        ) : (
          <CourseList items={lists[tab]} tab={tab} expired={lists.expired} />
        )}
      </section>

      {/* After To do in the page, so a phone shows what's due first. */}
      <aside
        aria-labelledby="week-heading"
        className="self-start rounded-card border border-border bg-card p-6 lg:mt-14"
      >
        <h2 id="week-heading" className="pb-5 font-display text-xl">
          This week
        </h2>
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
  );
}
