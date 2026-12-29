"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  Check,
  PaperPlaneTilt,
  Prohibit,
  SealCheck,
} from "@phosphor-icons/react/dist/ssr";
import {
  useResendInvitation,
  useResetProgress,
  useSession,
  useSetUserActive,
  useUser,
} from "@corelearn/api-client";
import type { EnrolledCourse } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { PointsPill } from "@corelearn/ui/components/points-pill";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatRelativeDay } from "@corelearn/ui/lib/format";

import { RoleCard } from "@/features/admin/people/role-card";
import { HomeError } from "@/features/home/home-error";

function DetailSkeleton() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-9 w-1/3" />
      <Skeleton className="h-24 w-full rounded-card" />
      <Skeleton className="h-64 w-full rounded-card" />
    </div>
  );
}

/** One row of what this person is on, and how far through. */
function EnrolmentRow({ enrolled }: { enrolled: EnrolledCourse }) {
  const resetProgress = useResetProgress();
  const [confirming, setConfirming] = useState(false);
  const { enrollment, course } = enrolled;

  return (
    <li className="rounded-card border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2">
        <Link
          href={`/admin/courses/${course.id}` as never}
          className="font-medium underline-offset-4 hover:underline"
        >
          {course.title}
        </Link>
        <DueBadge
          due={enrollment.dueAt === null ? null : new Date(enrollment.dueAt)}
          completed={enrollment.status === "COMPLETED"}
        />
      </div>

      <ProgressBar
        size="sm"
        value={enrollment.progressPercent}
        label={`${course.title} progress`}
        minutesRemaining={enrollment.minutesRemaining}
      />

      <div className="flex flex-wrap items-center gap-3 pt-3">
        <p className="text-sm text-muted-foreground">
          Enrolled {formatRelativeDay(new Date(enrollment.enrolledAt))} ·{" "}
          {enrollment.source.toLowerCase()}
        </p>

        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm">Wipe their progress on this course?</p>
            <Button
              size="sm"
              variant="destructive"
              disabled={resetProgress.isPending}
              onClick={() => {
                resetProgress.mutate(enrollment.id, {
                  onSuccess: () => {
                    setConfirming(false);
                  },
                });
              }}
            >
              {resetProgress.isPending ? "Resetting…" : "Yes, reset it"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setConfirming(false);
              }}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={() => {
              setConfirming(true);
            }}
          >
            <ArrowCounterClockwise weight={ICON_WEIGHT} aria-hidden />
            Reset progress
          </Button>
        )}
      </div>

      {resetProgress.error ? (
        <p role="alert" className="pt-2 text-sm text-destructive">
          {resetProgress.error.message}
        </p>
      ) : null}
    </li>
  );
}

/**
 * One person, and everything the organisation knows about their learning.
 *
 * There is no edit form. A name is its owner's to change, and a field that
 * cannot save is worse than a value with an explanation. Their role is the
 * exception, and it is an administrator's: see RoleCard.
 */
export function UserDetailView({ userId }: { userId: string }) {
  const user = useUser(userId);
  const session = useSession();
  const setActive = useSetUserActive();
  const resend = useResendInvitation();

  if (user.isPending) return <DetailSkeleton />;

  if (user.error || !user.data) {
    return (
      <HomeError
        error={user.error ?? new Error("That person is not here.")}
        onRetry={() => void user.refetch()}
        title="This profile could not load"
      />
    );
  }

  const data = user.data;
  const person = data.user;
  const active = data.status !== "DEACTIVATED";
  // The API refuses it anyway; a button that can only fail is not offered.
  const isSelf = session.data?.user.id === person.id;

  return (
    <>
      <PageHeader
        title={`${person.firstName} ${person.lastName}`}
        description={person.email}
        above={
          <Button variant="ghost" size="sm" asChild className="-ml-3">
            <Link href="/admin/users">
              <ArrowLeft weight={ICON_WEIGHT} />
              All users
            </Link>
          </Button>
        }
        actions={
          isSelf ? undefined : (
            <>
              {data.status === "INVITED" ? (
                <Button
                  variant="outline"
                  // Once is enough: the API refuses another for a few minutes.
                  disabled={resend.isPending || resend.isSuccess}
                  onClick={() => {
                    resend.mutate(userId);
                  }}
                >
                  {resend.isSuccess ? (
                    <Check weight={ICON_WEIGHT} aria-hidden />
                  ) : (
                    <PaperPlaneTilt weight={ICON_WEIGHT} aria-hidden />
                  )}
                  {resend.isPending
                    ? "Sending…"
                    : resend.isSuccess
                      ? "Invite sent"
                      : "Resend invite"}
                </Button>
              ) : null}
              <Button
                variant="outline"
                disabled={setActive.isPending}
                onClick={() => {
                  setActive.mutate({ userId, active: !active });
                }}
              >
                {active ? <Prohibit weight={ICON_WEIGHT} aria-hidden /> : null}
                {setActive.isPending ? "Saving…" : active ? "Deactivate" : "Reactivate"}
              </Button>
            </>
          )
        }
        below={
          <div className="flex flex-wrap items-center gap-2">
            {data.status === "INVITED" ? (
              <Badge variant="secondary">Invited, not yet accepted</Badge>
            ) : null}
            {!active ? <Badge variant="destructive">Deactivated</Badge> : null}
            {data.groupNames.map((name) => (
              <Badge key={name} variant="secondary">
                {name}
              </Badge>
            ))}
            {data.groupNames.length === 0 ? (
              <p className="text-sm text-muted-foreground">In no groups</p>
            ) : null}
          </div>
        }
      />

      <RoleCard person={person} status={data.status} isSelf={isSelf} />

      <div className="grid gap-4 pt-4 pb-8 sm:grid-cols-3">
        <div className="rounded-card border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Points</p>
          <div className="pt-2">
            <PointsPill points={data.pointsTotal} />
          </div>
        </div>
        <div className="rounded-card border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Certificates</p>
          <p className="flex items-center gap-2 pt-2 font-display text-2xl tabular-nums">
            <SealCheck size={20} weight={ICON_WEIGHT} aria-hidden />
            {data.certificateCount}
          </p>
        </div>
        <div className="rounded-card border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Last seen</p>
          <p className="pt-2 font-medium">
            {data.lastActiveAt === null
              ? "Never signed in"
              : formatRelativeDay(new Date(data.lastActiveAt))}
          </p>
        </div>
      </div>

      <section aria-labelledby="enrolments-heading">
        <h2 id="enrolments-heading" className="pb-4 font-display text-xl">
          What they are on
        </h2>

        {data.enrollments.length === 0 ? (
          <EmptyState
            size="sm"
            className="rounded-card border border-dashed border-border"
            illustration={<NoCoursesIllustration size={72} />}
            title="Not enrolled on anything"
            body="Put them in a group that enrols people, or assign a course directly."
            action={
              <Button asChild>
                <Link href="/admin/enrollments">Enrol them on something</Link>
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-3 xl:grid-cols-2">
            {data.enrollments.map((enrolled) => (
              <EnrolmentRow key={enrolled.enrollment.id} enrolled={enrolled} />
            ))}
          </ul>
        )}
      </section>

      {setActive.error ? (
        <p role="alert" className="pt-4 text-sm text-destructive">
          {setActive.error.message}
        </p>
      ) : null}

      {resend.error ? (
        <p role="alert" className="pt-4 text-sm text-destructive">
          {resend.error.message}
        </p>
      ) : null}
    </>
  );
}
