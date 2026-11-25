"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  useConsoleRoles,
  useConsoleSession,
  useConsoleStaffMember,
  useResendStaffInvitation,
  useResetStaffTwoFactor,
  useSendStaffPasswordLink,
  useSignOutStaff,
  useUpdateStaff,
} from "@corelearn/api-client";
import type { ConsoleRole, UpdateStaffRequest } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { formatShortDate } from "@corelearn/ui/lib/format";

import {
  SELECT_CLASS,
  SessionsTable,
  describeBrowser,
  formatDateTime,
} from "@/features/console/console-lists";
import { SignInsTable } from "@/features/console/console-security";
import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
  Pill,
} from "@/features/console/console-shell";
import { consoleHref } from "@/lib/console";

type Message = { tone: "good" | "bad" | "waiting"; text: string };

/** A role as the select names it: a built-in role's key, or a custom role's id. */
const valueOf = (role: ConsoleRole) => role.id ?? role.role;

/**
 * One member of staff, for a super admin: their role, how they sign in, where
 * they are signed in, and what they have done.
 *
 * What is deliberately missing is any way to see or set their password. A
 * lost password is a link sent to them; a lost phone is two-factor reset, and
 * they set it up again themselves.
 */
export function ConsoleStaffMember({ id }: { id: string }) {
  const session = useConsoleSession();
  const member = useConsoleStaffMember(id);
  const roles = useConsoleRoles();
  const update = useUpdateStaff();
  const resend = useResendStaffInvitation();
  const resetTwoFactor = useResetStaffTwoFactor();
  const passwordLink = useSendStaffPasswordLink();
  const signOut = useSignOutStaff();
  const [message, setMessage] = useState<Message | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const roleId = useId();

  const back = (
    <Link
      href={consoleHref("/staff")}
      className="flex min-h-11 items-center self-start text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
    >
      ← All staff
    </Link>
  );

  if (member.isPending) {
    return (
      <>
        {back}
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-44 w-full rounded-card" />
          <Skeleton className="h-56 w-full rounded-card" />
        </div>
      </>
    );
  }
  if (member.error) {
    return (
      <>
        {back}
        <ConsoleError error={member.error} onRetry={() => void member.refetch()} />
      </>
    );
  }

  const { staff, security, activity } = member.data;
  const name = `${staff.firstName} ${staff.lastName}`.trim() || staff.email;
  const isSelf = staff.id === session.data?.staff.id;
  const busy =
    update.isPending ||
    resend.isPending ||
    resetTwoFactor.isPending ||
    passwordLink.isPending ||
    signOut.isPending;
  const refetch = () => void member.refetch();
  const failed = (error: Error) => {
    setMessage({ tone: "bad", text: error.message });
  };

  const change = (input: UpdateStaffRequest, done: string) => {
    update.mutate(
      { id, change: input },
      {
        onSuccess: () => {
          setMessage({ tone: "good", text: done });
          refetch();
        },
        onError: failed,
      },
    );
  };

  const lastSignIn = security.signIns.find((event) =>
    ["auth.signed-in", "auth.recovery-code"].includes(event.action),
  );
  const failedAttempts = security.signIns.filter((event) =>
    ["auth.wrong-password", "auth.wrong-code", "auth.locked"].includes(event.action),
  ).length;

  return (
    <>
      <ConsoleHeader
        above={back}
        title={name}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {staff.status === "ACTIVE" ? (
              <Pill tone="good">Active</Pill>
            ) : staff.status === "INVITED" ? (
              <Pill tone="info">Invited</Pill>
            ) : (
              <Pill tone="quiet">Deactivated</Pill>
            )}
            <span>
              {staff.email} · on the staff since{" "}
              {formatShortDate(new Date(staff.createdAt))}
            </span>
          </span>
        }
        actions={
          isSelf ? null : staff.status === "ACTIVE" ? (
            <Button
              variant="outline"
              className="text-destructive"
              disabled={busy}
              onClick={() => {
                change(
                  { status: "DEACTIVATED" },
                  `${name} is deactivated and signed out everywhere.`,
                );
              }}
            >
              Deactivate
            </Button>
          ) : staff.status === "DEACTIVATED" ? (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                change({ status: "ACTIVE" }, `${name} can sign in again.`);
              }}
            >
              Reactivate
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                resend.mutate(id, {
                  onSuccess: (result) => {
                    setMessage(
                      result.emailed
                        ? {
                            tone: "good",
                            text: `Invitation sent again to ${staff.email}.`,
                          }
                        : {
                            tone: "bad",
                            text: "The invitation could not be sent. Try again shortly.",
                          },
                    );
                  },
                  onError: failed,
                });
              }}
            >
              Send invitation again
            </Button>
          )
        }
      />

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {isSelf ? (
        <Notice tone="waiting">
          This is your own account. Change how you sign in from{" "}
          <Link href={consoleHref("/security")} className="font-semibold underline">
            Your security
          </Link>
          ; another super admin has to change your role.
        </Notice>
      ) : null}

      <div className="flex flex-wrap items-start gap-6">
        <Panel className="flex min-w-0 flex-[1_1_320px] flex-col gap-3 px-6 py-5">
          <h2 className="text-[17px] font-semibold">Role</h2>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={roleId} className="text-[13px] font-semibold">
              {isSelf
                ? "What you may do"
                : `What ${staff.firstName || "this person"} may do`}
            </label>
            <select
              id={roleId}
              className={SELECT_CLASS}
              disabled={isSelf || busy || !roles.data}
              value={staff.customRoleId ?? staff.role}
              onChange={(event) => {
                const picked = roles.data?.find(
                  (role) => valueOf(role) === event.target.value,
                );
                if (!picked) return;
                change(
                  picked.id === null
                    ? { role: picked.role }
                    : { role: "CUSTOM", customRoleId: picked.id },
                  `${name} is now ${picked.name}.`,
                );
              }}
            >
              {roles.data ? (
                <>
                  <optgroup label="Built in">
                    {roles.data
                      .filter((role) => role.id === null)
                      .map((role) => (
                        <option key={valueOf(role)} value={valueOf(role)}>
                          {role.name}
                        </option>
                      ))}
                  </optgroup>
                  {roles.data.some((role) => role.id !== null) ? (
                    <optgroup label="Your own">
                      {roles.data
                        .filter((role) => role.id !== null)
                        .map((role) => (
                          <option key={valueOf(role)} value={valueOf(role)}>
                            {role.name}
                          </option>
                        ))}
                    </optgroup>
                  ) : null}
                </>
              ) : (
                <option value={staff.customRoleId ?? staff.role}>{staff.roleName}</option>
              )}
            </select>
          </div>
          <p className="text-sm text-pretty text-muted-foreground">
            {roles.data?.find(
              (role) => valueOf(role) === (staff.customRoleId ?? staff.role),
            )?.description ?? ""}{" "}
            <Link
              href={consoleHref("/roles")}
              className="font-semibold text-primary-strong underline-offset-4 hover:underline"
            >
              See what each role allows
            </Link>
          </p>
          <p className="text-[13px] text-muted-foreground">
            A change applies at once, to sessions already open too.
          </p>
        </Panel>

        <Panel className="flex min-w-0 flex-[1_1_320px] flex-col gap-3 px-6 py-5">
          <h2 className="text-[17px] font-semibold">Sign-in</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Two-factor</dt>
            <dd>
              {security.twoFactor.enabledAt
                ? `On since ${formatShortDate(new Date(security.twoFactor.enabledAt))} · ${String(security.twoFactor.recoveryCodesLeft)} of 8 recovery codes left`
                : "Not set up yet: asked for at their next sign-in"}
            </dd>
            <dt className="text-muted-foreground">Password</dt>
            <dd>
              {security.passwordChangedAt
                ? `Last changed ${formatShortDate(new Date(security.passwordChangedAt))}`
                : staff.status === "INVITED"
                  ? "Not chosen yet"
                  : "Not changed since before this was recorded"}
            </dd>
            <dt className="text-muted-foreground">Last sign-in</dt>
            <dd>
              {lastSignIn
                ? `${formatDateTime(lastSignIn.createdAt)} · ${describeBrowser(lastSignIn.userAgent)}`
                : "Never"}
            </dd>
            <dt className="text-muted-foreground">Failed attempts</dt>
            <dd>
              {failedAttempts === 0
                ? "None among the recent sign-ins"
                : `${String(failedAttempts)} among the recent sign-ins`}
            </dd>
          </dl>

          {isSelf ? null : confirmingReset ? (
            <div className="flex flex-col gap-2.5 border-t border-border pt-3">
              <p className="text-sm text-pretty">
                Reset two-factor for {name}? They are signed out everywhere and set it up
                again at their next sign-in. Do this only when you are sure it is them
                asking.
              </p>
              <div className="flex justify-end gap-2.5">
                <Button
                  variant="outline"
                  onClick={() => {
                    setConfirmingReset(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => {
                    resetTwoFactor.mutate(id, {
                      onSuccess: () => {
                        setConfirmingReset(false);
                        setMessage({
                          tone: "good",
                          text: `Two-factor is reset for ${name}. They set it up again at their next sign-in.`,
                        });
                        refetch();
                      },
                      onError: failed,
                    });
                  }}
                >
                  {resetTwoFactor.isPending ? "Resetting…" : "Reset two-factor"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="outline"
                disabled={busy || security.twoFactor.enabledAt === null}
                onClick={() => {
                  setConfirmingReset(true);
                }}
              >
                Reset two-factor
              </Button>
              <Button
                variant="outline"
                disabled={busy || staff.status !== "ACTIVE"}
                onClick={() => {
                  passwordLink.mutate(id, {
                    onSuccess: (result) => {
                      setMessage(
                        result.emailed
                          ? {
                              tone: "good",
                              text: `A link to choose a new password is on its way to ${staff.email}.`,
                            }
                          : {
                              tone: "bad",
                              text: "The email could not be sent. Try again shortly.",
                            },
                      );
                    },
                    onError: failed,
                  });
                }}
              >
                Send a password link
              </Button>
            </div>
          )}
          <p className="text-[13px] text-pretty text-muted-foreground">
            Resetting two-factor is for a lost phone. You cannot see or set
            anybody&rsquo;s password.
          </p>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <h2 className="text-[17px] font-semibold">
            {isSelf
              ? "Where you are signed in"
              : `Where ${staff.firstName || "this person"} is signed in`}
          </h2>
          {isSelf ? null : (
            <Button
              variant="outline"
              className="text-destructive"
              disabled={busy || security.sessions.length === 0}
              onClick={() => {
                signOut.mutate(
                  { id },
                  {
                    onSuccess: () => {
                      setMessage({
                        tone: "good",
                        text: `Signed ${name} out everywhere.`,
                      });
                      refetch();
                    },
                    onError: failed,
                  },
                );
              }}
            >
              Sign out everywhere
            </Button>
          )}
        </div>
        <SessionsTable
          sessions={security.sessions}
          busy={busy}
          onSignOut={(target) => {
            signOut.mutate(
              { id, sessionId: target.id },
              {
                onSuccess: () => {
                  setMessage({
                    tone: "good",
                    text: `Signed ${name} out of ${describeBrowser(target.userAgent)}.`,
                  });
                  refetch();
                },
                onError: failed,
              },
            );
          }}
        />
      </Panel>

      <Panel className="overflow-hidden">
        <h2 className="px-5 py-4 text-[17px] font-semibold">Recent sign-ins</h2>
        <SignInsTable events={security.signIns} />
      </Panel>

      <Panel className="flex flex-col gap-3.5 px-5 py-4">
        <h2 className="text-[17px] font-semibold">
          {isSelf
            ? "What you have done lately"
            : `What ${staff.firstName || "this person"} has done lately`}
        </h2>
        {activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing on record yet.</p>
        ) : (
          <ul className="flex flex-col gap-3.5 text-sm">
            {activity.map((event) => (
              <li key={event.id}>
                <p className="text-pretty">{event.summary}</p>
                <p className="text-[13px] text-muted-foreground">
                  {formatDateTime(event.createdAt)}
                  {event.ip ? ` · from ${event.ip}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
