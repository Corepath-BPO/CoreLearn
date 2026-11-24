"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { useSession, useUpdatePreferences } from "@corelearn/api-client";
import {
  hasPermission,
  type NotificationPreferences,
  type UserPreferences,
} from "@corelearn/contracts";

import { PageHeader } from "@corelearn/ui/components/page-header";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { Separator } from "@corelearn/ui/components/separator";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { HomeError } from "@/features/home/home-error";

const NOTIFICATION_ROWS: {
  key: keyof NotificationPreferences;
  label: string;
  description: string;
}[] = [
  {
    key: "courseAssigned",
    label: "A course is assigned to me",
    description: "Someone adds a course to your list.",
  },
  {
    key: "dueSoon",
    label: "Something is due soon",
    // Certificates ride on this one: renewing is something coming due, and a
    // sixth switch for a once-a-year reminder would be clutter (DECISIONS 185).
    // The number of days is the organisation's, so it is filled in below.
    description: "Before a deadline, and before a certificate of yours expires.",
  },
  {
    key: "overdue",
    label: "Something is overdue",
    description: "When a deadline passes, then at most once a week until it is done.",
  },
  {
    key: "submissionGraded",
    label: "My work has been marked",
    description: "An assignment, or a quiz's written answers, comes back marked.",
  },
  {
    key: "certificateEarned",
    label: "I earn a certificate",
    description: "A course that awards one is finished.",
  },
  {
    key: "weeklySummary",
    label: "Weekly summary",
    description: "One email on Monday: last week's learning, and what is coming up.",
  },
];

function SettingsSkeleton() {
  return (
    <div className="max-w-2xl space-y-4" aria-busy>
      <Skeleton className="h-32 w-full rounded-card" />
      <Skeleton className="h-64 w-full rounded-card" />
    </div>
  );
}

/**
 * Settings.
 *
 * Every change saves on the spot — there is no Save button, because a page of
 * toggles that silently discards your work when you navigate away is a trap.
 * The saving state is announced rather than shown as a spinner over the
 * control you just pressed.
 *
 * Profile fields are read-only in phase 1: names and email come from the
 * identity provider, and an editable field that cannot save is worse than one
 * that says why.
 *
 * Rendered in both areas: under learning at /settings, and under
 * administration at /admin/preferences, so an administrator changing how the
 * app looks for them is not sent out of the area they were working in.
 */
export function Settings({ title = "Settings" }: { title?: string } = {}) {
  const session = useSession();
  const updatePreferences = useUpdatePreferences();
  const [justSaved, setJustSaved] = useState(false);

  if (session.isPending) {
    return (
      <>
        <PageHeader title={title} description="How this behaves for you." />
        <SettingsSkeleton />
      </>
    );
  }

  if (session.error || !session.data) {
    return (
      <>
        <PageHeader title={title} />
        <HomeError
          error={session.error ?? new Error("You are not signed in.")}
          onRetry={() => void session.refetch()}
          title="Your settings could not load"
        />
      </>
    );
  }

  const { user, tenant } = session.data;
  const canEditPeople = hasPermission(session.data, "user:edit");
  const preferences = user.preferences;

  function save(next: UserPreferences) {
    updatePreferences.mutate(next, {
      onSuccess: () => {
        setJustSaved(true);
        window.setTimeout(() => {
          setJustSaved(false);
        }, 2000);
      },
    });
  }

  return (
    <>
      <PageHeader
        title={title}
        description="How this behaves for you."
        actions={
          <p
            aria-live="polite"
            className="flex items-center gap-2 text-sm text-muted-foreground"
          >
            {updatePreferences.isPending ? (
              "Saving…"
            ) : justSaved ? (
              <>
                <Check weight={ICON_WEIGHT} aria-hidden className="text-primary-strong" />
                Saved
              </>
            ) : (
              ""
            )}
          </p>
        }
      />

      <div className="max-w-2xl space-y-6">
        <section
          aria-labelledby="account-heading"
          className="rounded-card border border-border bg-card p-6"
        >
          <h2 id="account-heading" className="pb-1 font-medium">
            Your account
          </h2>
          <p className="pb-5 text-sm text-pretty text-muted-foreground">
            {canEditPeople ? (
              <>
                These come from {tenant.name}. Change them under{" "}
                <Link
                  href={`/admin/users/${user.id}`}
                  className="font-medium text-primary-strong hover:underline"
                >
                  your entry in Users
                </Link>
                .
              </>
            ) : (
              <>These come from {tenant.name}. Ask an administrator to change them.</>
            )}
          </p>

          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-6">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-medium">
                {user.firstName} {user.lastName}
              </dd>
            </div>
            <div className="flex justify-between gap-6">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium break-all">{user.email}</dd>
            </div>
            <div className="flex justify-between gap-6">
              <dt className="text-muted-foreground">Organisation</dt>
              <dd className="font-medium">{tenant.name}</dd>
            </div>
          </dl>
        </section>

        <section
          aria-labelledby="display-heading"
          className="rounded-card border border-border bg-card p-6"
        >
          <h2 id="display-heading" className="pb-3 font-medium">
            Display and privacy
          </h2>

          <div className="pb-4">
            <p id="theme-label" className="text-sm leading-none font-medium">
              Appearance
            </p>
            <p className="max-w-reading pt-1 pb-3 text-sm text-pretty text-muted-foreground">
              {/*
                Three options rather than a switch, because "follow my device"
                is a real answer and the commonest one — somebody who has told
                their machine they want dark should not have to tell us too.
              */}
              Follow your device, or pick one. Nothing else about the interface changes.
            </p>
            <SegmentedControl
              label="Appearance"
              value={preferences.theme}
              options={[
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
              onValueChange={(theme) => {
                save({ ...preferences, theme });
              }}
            />
          </div>

          <Separator />

          <div className="pt-4">
            <SettingToggle
              id="reduce-motion"
              label="Reduce motion"
              description="Turns off the animations, including the confetti when you finish a course. Your device setting is honoured either way."
              checked={preferences.reduceMotion}
              disabled={updatePreferences.isPending}
              onChange={(next) => {
                save({ ...preferences, reduceMotion: next });
              }}
            />
          </div>

          <Separator />

          <SettingToggle
            id="leaderboard-opt-in"
            label="Show me on the leaderboard"
            description="Your points always count towards your level and badges. This only controls whether colleagues see your name and score."
            checked={preferences.leaderboardOptIn}
            disabled={updatePreferences.isPending}
            onChange={(next) => {
              save({ ...preferences, leaderboardOptIn: next });
            }}
          />
        </section>

        <section
          aria-labelledby="notifications-heading"
          className="rounded-card border border-border bg-card p-6"
        >
          <h2 id="notifications-heading" className="pb-1 font-medium">
            Email me when
          </h2>
          <p className="pb-2 text-sm text-pretty text-muted-foreground">
            In-app notifications always arrive. This is about email.
          </p>

          {NOTIFICATION_ROWS.filter(
            // Switched off for the whole organisation: nothing to opt out of.
            (row) => row.key !== "weeklySummary" || tenant.settings.weeklySummaryEnabled,
          ).map((row, index) => (
            <div key={row.key}>
              {index > 0 ? <Separator /> : null}
              <SettingToggle
                id={`notify-${row.key}`}
                label={row.label}
                description={
                  row.key === "dueSoon"
                    ? `${String(tenant.settings.dueSoonDays)} ${tenant.settings.dueSoonDays === 1 ? "day" : "days"} before a deadline, and before a certificate of yours expires.`
                    : row.description
                }
                checked={preferences.notifications[row.key]}
                disabled={updatePreferences.isPending}
                onChange={(next) => {
                  save({
                    ...preferences,
                    notifications: { ...preferences.notifications, [row.key]: next },
                  });
                }}
              />
            </div>
          ))}
        </section>

        {updatePreferences.error ? (
          <p role="alert" className="text-sm text-destructive">
            {updatePreferences.error.message} Your change was not saved.
          </p>
        ) : null}
      </div>
    </>
  );
}
