"use client";

import { useState } from "react";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { useSession, useUpdatePreferences } from "@corelearn/api-client";
import type {
  NotificationPreferences,
  UserPreferences,
} from "@corelearn/contracts";

import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Separator } from "@corelearn/ui/components/separator";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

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
    description: "Three days before the deadline.",
  },
  {
    key: "overdue",
    label: "Something is overdue",
    description: "The day after a deadline passes.",
  },
  {
    key: "submissionGraded",
    label: "My work has been marked",
    description: "An assignment comes back with feedback.",
  },
  {
    key: "certificateEarned",
    label: "I earn a certificate",
    description: "A course that awards one is finished.",
  },
  {
    key: "weeklySummary",
    label: "Weekly summary",
    description: "One email on Monday with what is coming up.",
  },
];

/**
 * A toggle.
 *
 * A real `role="switch"` button rather than a checkbox: these settings apply
 * the moment they are pressed, and a checkbox implies a form you still have to
 * submit. The label is the button's accessible name, so the whole row is one
 * target rather than a small square next to some text.
 */
function Toggle({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <div className="min-w-0">
        <Label htmlFor={id} className="cursor-pointer text-base font-normal">
          {label}
        </Label>
        {description ? (
          <p className="pt-0.5 text-sm text-pretty text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>

      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => {
          onChange(!checked);
        }}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150",
          "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          checked ? "bg-primary" : "bg-input",
          disabled && "opacity-60",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "inline-block size-4 rounded-full bg-background shadow-raised transition-transform duration-150",
            checked ? "translate-x-6" : "translate-x-1",
          )}
        />
      </button>
    </div>
  );
}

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
 */
export function Settings() {
  const session = useSession();
  const updatePreferences = useUpdatePreferences();
  const [justSaved, setJustSaved] = useState(false);

  if (session.isPending) {
    return (
      <>
        <PageHeader title="Settings" description="How CoreLearn behaves for you." />
        <SettingsSkeleton />
      </>
    );
  }

  if (session.error || !session.data) {
    return (
      <>
        <PageHeader title="Settings" />
        <HomeError
          error={session.error ?? new Error("You are not signed in.")}
          onRetry={() => void session.refetch()}
          title="Your settings could not load"
        />
      </>
    );
  }

  const { user, tenant } = session.data;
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
        title="Settings"
        description="How CoreLearn behaves for you."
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
            These come from {tenant.name}. Ask an administrator to change them.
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

          <Toggle
            id="reduce-motion"
            label="Reduce motion"
            description="Turns off the animations, including the confetti when you finish a course. Your device setting is honoured either way."
            checked={preferences.reduceMotion}
            disabled={updatePreferences.isPending}
            onChange={(next) => {
              save({ ...preferences, reduceMotion: next });
            }}
          />

          <Separator />

          <Toggle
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

          {NOTIFICATION_ROWS.map((row, index) => (
            <div key={row.key}>
              {index > 0 ? <Separator /> : null}
              <Toggle
                id={`notify-${row.key}`}
                label={row.label}
                description={row.description}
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
