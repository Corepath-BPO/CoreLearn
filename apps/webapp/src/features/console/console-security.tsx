"use client";

import { useId, useState, type FormEvent } from "react";
import {
  ApiClientError,
  useChangeOwnPassword,
  useConsoleSecurity,
  useNewRecoveryCodes,
  useRestartTwoFactor,
  useRevokeOwnSession,
  useSignOutOthers,
} from "@corelearn/api-client";
import {
  ChangeOwnPasswordRequestSchema,
  type StaffAuditEvent,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { formatShortDate } from "@corelearn/ui/lib/format";

import { RecoveryCodes } from "@/features/console/console-auth";
import {
  SessionsTable,
  describeBrowser,
  formatDateTime,
} from "@/features/console/console-lists";
import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
  Pill,
  type PillTone,
} from "@/features/console/console-shell";

type Message = { tone: "good" | "bad"; text: string };

/** How a sign-in attempt reads in the list, and how loudly. */
const SIGN_IN_RESULT: Record<string, { label: string; tone: PillTone }> = {
  "auth.signed-in": { label: "Signed in", tone: "good" },
  "auth.recovery-code": { label: "Signed in with a recovery code", tone: "waiting" },
  "auth.wrong-password": { label: "Wrong password", tone: "bad" },
  "auth.wrong-code": { label: "Wrong code", tone: "waiting" },
  "auth.locked": { label: "Locked: too many wrong codes", tone: "bad" },
};

/**
 * Your own account: how you sign in, where you are signed in, and every
 * recent attempt on it — the failed ones too, which are the ones worth
 * noticing.
 */
export function ConsoleSecurity() {
  const security = useConsoleSecurity();
  const revoke = useRevokeOwnSession();
  const signOutOthers = useSignOutOthers();
  const [message, setMessage] = useState<Message | null>(null);

  if (security.isPending) {
    return (
      <>
        <ConsoleHeader title="Your security" />
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-44 w-full rounded-card" />
          <Skeleton className="h-56 w-full rounded-card" />
        </div>
      </>
    );
  }
  if (security.error) {
    return (
      <>
        <ConsoleHeader title="Your security" />
        <ConsoleError error={security.error} onRetry={() => void security.refetch()} />
      </>
    );
  }

  const data = security.data;
  const others = data.sessions.filter((session) => !session.current).length;

  return (
    <>
      <ConsoleHeader
        title="Your security"
        description="How you sign in, where you are signed in, and every recent sign-in to your account."
      />

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      <div className="flex flex-wrap items-start gap-6">
        <TwoFactorPanel
          enabledAt={data.twoFactor.enabledAt}
          recoveryCodesLeft={data.twoFactor.recoveryCodesLeft}
        />
        <PasswordPanel changedAt={data.passwordChangedAt} onMessage={setMessage} />
      </div>

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="text-[17px] font-semibold">Where you are signed in</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Sessions end after a day without use, and after a week at most.
            </p>
          </div>
          <Button
            variant="outline"
            disabled={others === 0 || signOutOthers.isPending}
            onClick={() => {
              signOutOthers.mutate(undefined, {
                onSuccess: () => {
                  setMessage({ tone: "good", text: "Signed out everywhere else." });
                },
                onError: (error) => {
                  setMessage({ tone: "bad", text: error.message });
                },
              });
            }}
          >
            Sign out everywhere else
          </Button>
        </div>
        <SessionsTable
          sessions={data.sessions}
          busy={revoke.isPending}
          onSignOut={(session) => {
            revoke.mutate(session.id, {
              onSuccess: () => {
                setMessage({
                  tone: "good",
                  text: `Signed out of ${describeBrowser(session.userAgent)}.`,
                });
              },
              onError: (error) => {
                setMessage({ tone: "bad", text: error.message });
              },
            });
          }}
        />
      </Panel>

      <Panel className="overflow-hidden">
        <div className="px-5 py-4">
          <h2 className="text-[17px] font-semibold">Recent sign-ins</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            The last attempts on your account, including the ones that failed.
          </p>
        </div>
        <SignInsTable events={data.signIns} />
        <p className="border-t border-border px-5 py-3.5 text-[13px] text-pretty text-muted-foreground">
          You get an email whenever your account is signed in to from a browser it has not
          used before.
        </p>
      </Panel>
    </>
  );
}

/** Recent sign-in attempts. Shared with a member of staff's own page. */
export function SignInsTable({ events }: { events: readonly StaffAuditEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="border-t border-border px-5 py-5 text-muted-foreground">
        No sign-ins on record yet.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="bg-muted text-left text-muted-foreground">
            <th scope="col" className="px-5 py-2.5 font-semibold">
              When
            </th>
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Result
            </th>
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Device
            </th>
            <th scope="col" className="px-5 py-2.5 font-semibold">
              Address
            </th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => {
            const result = SIGN_IN_RESULT[event.action] ?? {
              label: event.summary,
              tone: "quiet" as const,
            };
            return (
              <tr key={event.id} className="border-t border-border">
                <td className="px-5 py-3 whitespace-nowrap">
                  {formatDateTime(event.createdAt)}
                </td>
                <td className="px-3 py-3">
                  <Pill tone={result.tone}>{result.label}</Pill>
                </td>
                <td className="px-3 py-3">{describeBrowser(event.userAgent)}</td>
                <td className="px-5 py-3">{event.ip ?? "Unknown"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Two-factor: always on, so what there is to do is move it to a new phone or
 * replace the recovery codes — both only after the password and a code.
 */
function TwoFactorPanel({
  enabledAt,
  recoveryCodesLeft,
}: {
  enabledAt: string | null;
  recoveryCodesLeft: number;
}) {
  const [doing, setDoing] = useState<"move" | "codes" | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const restart = useRestartTwoFactor();
  const newCodes = useNewRecoveryCodes();
  const passwordId = useId();
  const codeId = useId();

  const active = doing === "move" ? restart : newCodes;
  const fieldError = (field: string) =>
    active.error instanceof ApiClientError
      ? active.error.fieldErrors?.[field]?.[0]
      : undefined;
  const otherError =
    active.error && !fieldError("password") && !fieldError("code")
      ? active.error.message
      : null;

  const close = () => {
    setDoing(null);
    setPassword("");
    setCode("");
    restart.reset();
    newCodes.reset();
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    const input = { password, code: code.trim() };
    if (doing === "move") {
      restart.mutate(input, {
        onSuccess: () => {
          // Back to the set-up step, which the sign-in page shows.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/login?next=%2Fsecurity");
        },
      });
    } else {
      newCodes.mutate(input);
    }
  }

  return (
    <Panel className="flex min-w-0 flex-[1_1_340px] flex-col gap-3 px-6 py-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">Two-factor sign-in</h2>
        <Pill tone="good">On</Pill>
      </div>

      {newCodes.data && doing === "codes" ? (
        <RecoveryCodes codes={newCodes.data} doneLabel="Done" onDone={close} />
      ) : (
        <>
          <p className="text-sm text-pretty text-muted-foreground">
            Authenticator app
            {enabledAt ? `, set up ${formatShortDate(new Date(enabledAt))}` : ""}.
            Required for every member of staff, so it cannot be turned off.
          </p>
          <p className="text-sm">
            Recovery codes:{" "}
            <strong className="font-semibold">{recoveryCodesLeft} of 8 left</strong>
          </p>

          {doing === null ? (
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="outline"
                onClick={() => {
                  setDoing("move");
                }}
              >
                Move to a new phone
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setDoing("codes");
                }}
              >
                New recovery codes
              </Button>
            </div>
          ) : (
            <form
              onSubmit={submit}
              noValidate
              className="flex flex-col gap-3 border-t border-border pt-3"
            >
              <p className="text-sm text-pretty">
                {doing === "move"
                  ? "Confirm it is you. Your current authenticator stops working, you are signed out everywhere else, and you set up the new one straight away."
                  : "Confirm it is you. The codes you have now stop working and eight new ones replace them."}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={passwordId}>Your password</Label>
                  <Input
                    id={passwordId}
                    type="password"
                    autoComplete="current-password"
                    aria-invalid={Boolean(fieldError("password"))}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                    }}
                  />
                  {fieldError("password") ? (
                    <p role="alert" className="text-sm text-destructive">
                      {fieldError("password")}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={codeId}>Code from your app</Label>
                  <Input
                    id={codeId}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    aria-invalid={Boolean(fieldError("code"))}
                    value={code}
                    onChange={(event) => {
                      setCode(event.target.value);
                    }}
                  />
                  {fieldError("code") ? (
                    <p role="alert" className="text-sm text-destructive">
                      {fieldError("code")}
                    </p>
                  ) : null}
                </div>
              </div>
              {otherError ? <Notice tone="bad">{otherError}</Notice> : null}
              <div className="flex justify-end gap-2.5">
                <Button type="button" variant="outline" onClick={close}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    active.isPending || password.length === 0 || code.trim().length < 6
                  }
                >
                  {active.isPending
                    ? "Checking…"
                    : doing === "move"
                      ? "Move to a new phone"
                      : "Make new codes"}
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </Panel>
  );
}

function PasswordPanel({
  changedAt,
  onMessage,
}: {
  changedAt: string | null;
  onMessage: (message: Message) => void;
}) {
  const change = useChangeOwnPassword();
  const [values, setValues] = useState({
    currentPassword: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const ids = { current: useId(), next: useId(), confirm: useId() };

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = ChangeOwnPasswordRequestSchema.safeParse(values);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? "password")] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    change.mutate(parsed.data, {
      onSuccess: () => {
        setValues({ currentPassword: "", password: "", confirmPassword: "" });
        onMessage({
          tone: "good",
          text: "Password changed. You are signed out everywhere else.",
        });
      },
      onError: (error) => {
        if (error instanceof ApiClientError && error.fieldErrors) {
          setErrors(
            Object.fromEntries(
              Object.entries(error.fieldErrors).map(([key, messages]) => [
                key,
                messages[0] ?? "",
              ]),
            ),
          );
        } else {
          onMessage({ tone: "bad", text: error.message });
        }
      },
    });
  }

  const field = (
    id: string,
    label: string,
    key: keyof typeof values,
    autoComplete: string,
  ) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="password"
        autoComplete={autoComplete}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `${id}-error` : undefined}
        value={values[key]}
        onChange={(event) => {
          setValues({ ...values, [key]: event.target.value });
        }}
      />
      {errors[key] ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {errors[key]}
        </p>
      ) : null}
    </div>
  );

  return (
    <Panel className="min-w-0 flex-[1_1_340px] px-6 py-5">
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <h2 className="text-[17px] font-semibold">Password</h2>
        <p className="text-sm text-pretty text-muted-foreground">
          {changedAt ? `Last changed ${formatShortDate(new Date(changedAt))}. ` : ""}
          Changing it signs you out everywhere else.
        </p>
        {field(ids.current, "Current password", "currentPassword", "current-password")}
        <div className="grid gap-3 sm:grid-cols-2">
          {field(ids.next, "New password", "password", "new-password")}
          {field(ids.confirm, "Type it again", "confirmPassword", "new-password")}
        </div>
        <Button
          type="submit"
          variant="outline"
          className="self-start"
          disabled={change.isPending}
        >
          {change.isPending ? "Changing…" : "Change password"}
        </Button>
      </form>
    </Panel>
  );
}
