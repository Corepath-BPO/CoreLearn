"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  useApproveSignup,
  useConsoleSession,
  useConsoleSignups,
  useRejectSignup,
} from "@corelearn/api-client";
import {
  hasStaffPermission,
  SIGNUP_STATE_LABEL,
  type ConsoleSignup,
  type SignupState,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import { formatRelativeDay, formatShortDate } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
  Pill,
  type PillTone,
} from "@/features/console/console-shell";
import { consoleHref } from "@/lib/console";

type Filter = SignupState | "ALL";

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: "PENDING", label: "Waiting for review" },
  { value: "UNCONFIRMED", label: "Email not confirmed" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "ALL", label: "All" },
];

const STATE_TONE: Record<SignupState, PillTone> = {
  PENDING: "waiting",
  UNCONFIRMED: "quiet",
  EXPIRED: "quiet",
  APPROVED: "good",
  REJECTED: "bad",
};

const EMPTY: Record<Filter, string> = {
  PENDING: "Nothing is waiting. New requests appear here once their email is confirmed.",
  UNCONFIRMED: "Nobody is part-way through signing up.",
  EXPIRED: "No links have expired.",
  APPROVED: "No requests have been approved yet.",
  REJECTED: "No requests have been rejected.",
  ALL: "Nobody has asked for an organisation yet.",
};

/**
 * The queue of people asking for an organisation, and deciding each one.
 *
 * Opens on the ones waiting, oldest first, because that is the work. The
 * other filters are for looking back, and for seeing who started and stopped.
 */
export function ConsoleSignups() {
  const [filter, setFilter] = useState<Filter>("PENDING");
  const session = useConsoleSession();
  const signups = useConsoleSignups(filter === "ALL" ? {} : { state: filter });
  const waiting = useConsoleSignups({ state: "PENDING" });
  const canReview = hasStaffPermission(session.data, "signup:review");
  const [outcome, setOutcome] = useState<{
    tone: "good" | "waiting";
    text: string;
  } | null>(null);

  return (
    <>
      <ConsoleHeader
        title="Sign-up requests"
        description="People asking for a new organisation. Approving creates it and emails them; rejecting creates nothing."
      />

      <div role="group" aria-label="Filter requests" className="flex flex-wrap gap-2">
        {FILTERS.map((option) => {
          const selected = option.value === filter;
          const count = option.value === "PENDING" ? (waiting.data?.length ?? 0) : null;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setFilter(option.value);
              }}
              className={cn(
                "min-h-11 rounded-full border px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected
                  ? "border-foreground bg-foreground font-semibold text-background"
                  : "border-input bg-card hover:bg-muted",
              )}
            >
              {option.label}
              {count !== null && count > 0 ? ` · ${String(count)}` : ""}
            </button>
          );
        })}
      </div>

      {outcome ? <Notice tone={outcome.tone}>{outcome.text}</Notice> : null}

      {signups.isPending ? (
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-28 w-full rounded-card" />
          <Skeleton className="h-28 w-full rounded-card" />
        </div>
      ) : signups.error ? (
        <ConsoleError error={signups.error} onRetry={() => void signups.refetch()} />
      ) : signups.data.length === 0 ? (
        <Panel className="p-8 text-center">
          <p className="text-pretty text-muted-foreground">{EMPTY[filter]}</p>
        </Panel>
      ) : (
        <ul className="flex flex-col gap-4">
          {signups.data.map((signup) => (
            <li key={signup.id}>
              <SignupCard
                signup={signup}
                canReview={canReview}
                onDecided={(text, emailed) => {
                  setOutcome({
                    tone: emailed ? "good" : "waiting",
                    text: emailed
                      ? text
                      : `${text} The email to them could not be sent, so tell them yourself.`,
                  });
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function SignupCard({
  signup,
  canReview,
  onDecided,
}: {
  signup: ConsoleSignup;
  canReview: boolean;
  onDecided: (text: string, emailed: boolean) => void;
}) {
  const approve = useApproveSignup();
  const reject = useRejectSignup();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const noteId = useId();
  const pending = signup.state === "PENDING";
  const busy = approve.isPending || reject.isPending;
  const who = `${signup.firstName} ${signup.lastName}`.trim();
  const problem = approve.error?.message ?? reject.error?.message ?? null;

  return (
    <Panel className="flex flex-col gap-4 px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[19px] font-semibold">{signup.organisationName}</h2>
            <Pill tone={STATE_TONE[signup.state]}>
              {pending && signup.confirmedAt
                ? `Waiting since ${formatRelativeDay(new Date(signup.confirmedAt)).toLowerCase()}`
                : SIGNUP_STATE_LABEL[signup.state]}
            </Pill>
          </div>
          <p className="text-sm text-muted-foreground">
            Asked for{" "}
            <strong className="font-semibold text-foreground">{signup.address}</strong>
          </p>
          <p className="text-sm">
            {who} · {signup.email} · asked {formatShortDate(new Date(signup.createdAt))}
          </p>

          {signup.decidedAt ? (
            <p className="text-sm text-muted-foreground">
              {signup.state === "APPROVED" ? "Approved" : "Rejected"}
              {signup.decidedBy ? ` by ${signup.decidedBy}` : ""} on{" "}
              {formatShortDate(new Date(signup.decidedAt))}
              {signup.decisionNote ? `: ${signup.decisionNote}` : ""}
              {signup.organisationId ? (
                <>
                  {" · "}
                  <Link
                    href={consoleHref(`/organisations/${signup.organisationId}`)}
                    className="font-semibold text-primary-strong underline-offset-4 hover:underline"
                  >
                    Open the organisation
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}

          {pending && !signup.slugAvailable ? (
            <Notice tone="bad">
              Another organisation already has this address, so it cannot be approved.
              Reject it and ask them to sign up again with a different one.
            </Notice>
          ) : null}
        </div>

        {pending && canReview && !rejecting ? (
          <div className="flex gap-2.5">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setRejecting(true);
              }}
            >
              Reject
            </Button>
            <Button
              disabled={busy || !signup.slugAvailable}
              onClick={() => {
                approve.mutate(signup.id, {
                  onSuccess: (result) => {
                    onDecided(
                      `${signup.organisationName} is created, with ${who} as its administrator.`,
                      result.emailed,
                    );
                  },
                });
              }}
            >
              {approve.isPending ? "Approving…" : "Approve"}
            </Button>
          </div>
        ) : null}
      </div>

      {rejecting ? (
        <form
          className="flex flex-col gap-2.5 border-t border-border pt-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            reject.mutate(
              { id: signup.id, note },
              {
                onSuccess: (result) => {
                  onDecided(
                    `Rejected the request for ${signup.organisationName}.`,
                    result.emailed,
                  );
                },
              },
            );
          }}
        >
          <Label htmlFor={noteId}>Why are you rejecting it?</Label>
          <Textarea
            id={noteId}
            rows={2}
            value={note}
            aria-describedby={`${noteId}-hint`}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
          <p id={`${noteId}-hint`} className="text-[13px] text-muted-foreground">
            For staff only. They get a polite email saying the request was not approved,
            without this note.
          </p>
          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setRejecting(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={busy || note.trim().length < 3}
            >
              {reject.isPending ? "Rejecting…" : "Reject request"}
            </Button>
          </div>
        </form>
      ) : null}

      {problem ? <Notice tone="bad">{problem}</Notice> : null}
    </Panel>
  );
}
