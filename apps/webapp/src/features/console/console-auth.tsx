"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import QRCode from "qrcode";
import {
  ApiClientError,
  useConsoleAuthState,
  useConsoleForgotPassword,
  useConsoleSignIn,
  useConsoleSignOut,
  useEnableTwoFactor,
  useStaffSetPassword,
  useStaffTokenPreview,
  useTwoFactorSetup,
  useVerifyCode,
} from "@corelearn/api-client";
import {
  StaffSetPasswordRequestSchema,
  type ConsoleAuthState,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";

import { saveFile } from "@/features/console/console-lists";
import { consoleDestination, consoleHref } from "@/lib/console";

/**
 * Signing in to the console, and the pages that hand out a password.
 *
 * On the console's dark ground rather than an organisation's sign-in page:
 * somebody who lands here by mistake should see at once that it is not
 * theirs, and the first line under the heading says where theirs is.
 *
 * Signing in is two steps. The password earns a session that can only take
 * the second: a code from an authenticator app, or — the first time — setting
 * that app up. Which step somebody is on is the API's to say, so reloading
 * the page, or coming back to it, carries on from where they were (DECISIONS
 * 260).
 */

export function ConsoleAuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-7 bg-[#1a2014] px-4 py-12 text-[#e8ece3]">
      <div className="flex items-center gap-3">
        <span aria-hidden className="size-[38px] rounded-[11px] bg-[#7bc043]" />
        <div>
          <div className="font-display text-[22px] leading-tight font-bold">
            CoreLearn
          </div>
          <div className="text-xs tracking-[0.1em] text-[#a3ac99] uppercase">Console</div>
        </div>
      </div>
      <div className="w-full max-w-[420px] rounded-2xl bg-card p-8 text-card-foreground">
        {children}
      </div>
      <p className="max-w-[420px] text-center text-[13px] text-pretty text-[#a3ac99]">
        Staff sessions end after a day without use, and after a week at most.
      </p>
    </div>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (props: {
    id: string;
    "aria-describedby": string | undefined;
    "aria-invalid": boolean;
  }) => ReactNode;
}) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": Boolean(error) })}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const LINK_CLASS =
  "flex min-h-11 items-center self-center text-sm font-semibold text-primary-strong underline-offset-4 hover:underline";

/** What a refused request says: against its field if it names one, else as it reads. */
function problemOf(error: Error | null, field: string): string | undefined {
  if (!error) return undefined;
  if (error instanceof ApiClientError) {
    return error.fieldErrors?.[field]?.[0] ?? error.message;
  }
  return error.message;
}

/**
 * The sign-in page: whichever step this browser is on.
 *
 * A whole page load at the end rather than a client navigation, so the proxy
 * and every query start again from the session that now exists.
 */
export function ConsoleSignIn() {
  const params = useSearchParams();
  const remote = useConsoleAuthState();
  // What the last request said, which is newer than what the page loaded with.
  const [local, setLocal] = useState<ConsoleAuthState | null>(null);
  const state = local ?? remote.data ?? null;

  const enter = () => {
    window.location.assign(consoleDestination(params.get("next")));
  };

  useEffect(() => {
    if (state === "SIGNED_IN") enter();
    // `enter` reads the address bar; the state is what this waits on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  if (state === null || state === "SIGNED_IN") {
    return (
      <div className="space-y-5" aria-busy>
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }

  if (state === "CODE_REQUIRED") {
    return (
      <CodeStep
        onDone={enter}
        onStartAgain={() => {
          setLocal("SIGNED_OUT");
        }}
      />
    );
  }
  if (state === "SETUP_REQUIRED") {
    return (
      <SetupStep
        onDone={enter}
        onStartAgain={() => {
          setLocal("SIGNED_OUT");
        }}
      />
    );
  }
  return <PasswordStep onStep={setLocal} />;
}

function PasswordStep({ onStep }: { onStep: (state: ConsoleAuthState) => void }) {
  const signIn = useConsoleSignIn();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    signIn.mutate({ email: email.trim(), password }, { onSuccess: onStep });
  }

  const failed =
    signIn.error instanceof ApiClientError && signIn.error.status === 401
      ? "That email and password do not match a staff account."
      : (signIn.error?.message ?? null);

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div>
        <h1 className="font-display text-2xl font-bold">Staff sign-in</h1>
        <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
          For CoreLearn&rsquo;s own team. To sign in to your organisation, go to its own
          address instead.
        </p>
      </div>

      <Field label="Email">
        {(field) => (
          <Input
            {...field}
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
          />
        )}
      </Field>
      <Field label="Password">
        {(field) => (
          <Input
            {...field}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
        )}
      </Field>

      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          {failed}
        </p>
      ) : null}

      <Button type="submit" disabled={signIn.isPending}>
        {signIn.isPending ? "Checking…" : "Continue"}
      </Button>
      <Link href={consoleHref("/forgot-password")} className={LINK_CLASS}>
        Forgot your password?
      </Link>
    </form>
  );
}

/** Abandons a half-finished sign-in, so somebody else can start one on this browser. */
function StartAgain({ onStartAgain }: { onStartAgain: () => void }) {
  const signOut = useConsoleSignOut();
  return (
    <button
      type="button"
      className={LINK_CLASS}
      disabled={signOut.isPending}
      onClick={() => {
        signOut.mutate(undefined, { onSettled: onStartAgain });
      }}
    >
      Sign in as somebody else
    </button>
  );
}

function CodeStep({
  onDone,
  onStartAgain,
}: {
  onDone: () => void;
  onStartAgain: () => void;
}) {
  const verify = useVerifyCode();
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);

  // Focus follows what the person just did, rather than `autoFocus`: onto the
  // field once their password is accepted, and back to it when they switch
  // between a code and a recovery code.
  useEffect(() => {
    codeRef.current?.focus();
  }, [recovery]);

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        verify.mutate(code.trim(), { onSuccess: onDone });
      }}
    >
      <div>
        <h1 className="font-display text-2xl font-bold">
          {recovery ? "Enter a recovery code" : "Enter your code"}
        </h1>
        <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
          {recovery
            ? "One of the eight codes you saved when you set up two-factor. Each works once."
            : "Open your authenticator app and type the 6-digit code for CoreLearn Console."}
        </p>
      </div>

      <Field
        label={recovery ? "Recovery code" : "6-digit code"}
        error={problemOf(verify.error, "code")}
      >
        {(field) => (
          <Input
            {...field}
            // Remounted when the kind of code changes, so the keyboard does too.
            key={recovery ? "recovery" : "code"}
            ref={codeRef}
            inputMode={recovery ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            className="h-13 text-center text-xl font-semibold tracking-[0.2em]"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
            }}
          />
        )}
      </Field>

      <Button
        type="submit"
        disabled={verify.isPending || verify.isSuccess || code.trim().length < 6}
      >
        {verify.isPending || verify.isSuccess ? "Signing in…" : "Verify and sign in"}
      </Button>
      <button
        type="button"
        className={LINK_CLASS}
        onClick={() => {
          setRecovery(!recovery);
          setCode("");
          verify.reset();
        }}
      >
        {recovery ? "Use a code from your app instead" : "Use a recovery code instead"}
      </button>
      <p className="text-center text-[13px] text-pretty text-muted-foreground">
        Five wrong codes lock sign-in for 15 minutes. Lost your phone and your codes? A
        super admin can reset your two-factor from the Staff page.
      </p>
      <StartAgain onStartAgain={onStartAgain} />
    </form>
  );
}

function SetupStep({
  onDone,
  onStartAgain,
}: {
  onDone: () => void;
  onStartAgain: () => void;
}) {
  const setup = useTwoFactorSetup(true);
  const enable = useEnableTwoFactor();
  const [code, setCode] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const uri = setup.data?.otpauthUri ?? null;

  useEffect(() => {
    if (!uri) return;
    let current = true;
    // Drawn in the browser: the secret never goes to anybody to be drawn.
    QRCode.toDataURL(uri, { margin: 1, width: 264 }).then(
      (url) => {
        if (current) setQr(url);
      },
      () => {
        if (current) setQr(null);
      },
    );
    return () => {
      current = false;
    };
  }, [uri]);

  if (enable.data) return <RecoveryCodes codes={enable.data} onDone={onDone} />;

  if (setup.error) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-2xl font-bold">Set-up could not start</h1>
        <p className="text-sm text-pretty text-muted-foreground" role="alert">
          {setup.error.message}
        </p>
        <Button variant="outline" onClick={() => void setup.refetch()}>
          Try again
        </Button>
        <StartAgain onStartAgain={onStartAgain} />
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        enable.mutate(code.trim());
      }}
    >
      <div>
        <h1 className="font-display text-2xl font-bold">Set up two-factor sign-in</h1>
        <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
          Staff accounts open every organisation, so a password alone is not enough. You
          need an authenticator app such as Google Authenticator, Microsoft Authenticator
          or 1Password.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        {qr ? (
          // A data URL made a moment ago; next/image has nothing to optimise.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qr}
            alt="QR code to scan with your authenticator app"
            width={132}
            height={132}
            className="size-[132px] shrink-0 rounded-lg border border-border bg-white"
          />
        ) : (
          <Skeleton className="size-[132px] shrink-0 rounded-lg" />
        )}
        <div className="flex min-w-0 flex-[1_1_180px] flex-col gap-1.5 text-sm">
          <p>
            <strong className="font-semibold">1.</strong> Scan this with your app.
          </p>
          <p className="text-muted-foreground">Cannot scan? Type this key instead:</p>
          {setup.data ? (
            <code className="rounded-md bg-muted px-2 py-1.5 text-[13px] break-all">
              {setup.data.secret}
            </code>
          ) : (
            <Skeleton className="h-8 w-full" />
          )}
        </div>
      </div>

      <Field
        label="2. Type the code your app shows"
        error={problemOf(enable.error, "code")}
      >
        {(field) => (
          <Input
            {...field}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
            }}
          />
        )}
      </Field>

      <Button
        type="submit"
        disabled={enable.isPending || !setup.data || code.trim().length < 6}
      >
        {enable.isPending ? "Checking…" : "Turn on two-factor"}
      </Button>
      <StartAgain onStartAgain={onStartAgain} />
    </form>
  );
}

/**
 * The recovery codes, shown once: here after setting up, and on Your security
 * after asking for new ones. Nothing moves on until the box is ticked,
 * because there is no second look at them.
 */
export function RecoveryCodes({
  codes,
  onDone,
  doneLabel = "Continue to the console",
}: {
  codes: readonly string[];
  onDone: () => void;
  doneLabel?: string;
}) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const savedId = useId();
  const text = codes.join("\n");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-2xl font-bold">Save your recovery codes</h2>
        <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
          Each works once, if you lose your phone. They are shown only now. Keep them
          somewhere safe, not in your email.
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-3.5 font-mono text-sm">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex gap-2.5">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={() => {
            saveFile({
              fileName: "corelearn-console-recovery-codes.txt",
              data: new Blob(
                [`CoreLearn Console recovery codes. Each works once.\n\n${text}\n`],
                { type: "text/plain" },
              ),
            });
          }}
        >
          Download
        </Button>
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true);
            });
          }}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <label htmlFor={savedId} className="flex min-h-11 items-start gap-2.5 text-sm">
        <input
          id={savedId}
          type="checkbox"
          className="mt-0.5 size-5 shrink-0"
          checked={saved}
          onChange={(event) => {
            setSaved(event.target.checked);
          }}
        />
        I have saved these codes
      </label>
      <Button type="button" disabled={!saved} onClick={onDone}>
        {doneLabel}
      </Button>
    </div>
  );
}

export function ConsoleForgotPassword() {
  const forgot = useConsoleForgotPassword();
  const [email, setEmail] = useState("");

  if (forgot.isSuccess) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-2xl font-bold">Check your email</h1>
        <p className="text-sm text-pretty text-muted-foreground" role="status">
          If {email.trim()} is a staff account, a link to choose a new password is on its
          way. It works for one hour. You will still need your authenticator app to sign
          in.
        </p>
        <Button variant="outline" asChild>
          <Link href={consoleHref("/login")}>Back to sign-in</Link>
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        forgot.mutate(email.trim());
      }}
    >
      <div>
        <h1 className="font-display text-2xl font-bold">Reset your password</h1>
        <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
          Enter your staff email and we will send a link to choose a new one.
        </p>
      </div>
      <Field label="Email" error={forgot.error?.message}>
        {(field) => (
          <Input
            {...field}
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
          />
        )}
      </Field>
      <Button type="submit" disabled={forgot.isPending || email.trim().length === 0}>
        {forgot.isPending ? "Sending…" : "Send the link"}
      </Button>
      <Link href={consoleHref("/login")} className={LINK_CLASS}>
        Back to sign-in
      </Link>
    </form>
  );
}

export function ConsoleSetPassword({ token }: { token: string }) {
  const preview = useStaffTokenPreview(token);
  const setPassword = useStaffSetPassword();
  const [password, setPasswordValue] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (preview.isPending) {
    return (
      <div className="space-y-4" aria-busy>
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }

  if (preview.error) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-2xl font-bold">That link did not work</h1>
        <p className="text-sm text-pretty text-muted-foreground">
          {preview.error.message}
        </p>
        <Button variant="outline" asChild>
          <Link href={consoleHref("/forgot-password")}>Get a new link</Link>
        </Button>
      </div>
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = StaffSetPasswordRequestSchema.safeParse({
      token,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "password");
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setPassword.mutate(parsed.data, {
      onSuccess: () => {
        // On to the second step, which the sign-in page shows: setting
        // two-factor up for a new account, a code for one that has it. A
        // whole page load on purpose, so the proxy sees the new cookie.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/login");
      },
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div>
        <h1 className="font-display text-2xl font-bold">
          {preview.data.invitation ? "Choose a password" : "Choose a new password"}
        </h1>
        <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
          {preview.data.invitation
            ? "The first of two steps. Next you set up two-factor sign-in with an authenticator app."
            : "Your other console sessions are signed out when you save it. You will be asked for a code from your authenticator app next."}
        </p>
      </div>
      <p className="rounded-lg bg-muted px-3.5 py-2.5 text-sm">
        For <strong className="font-semibold">{preview.data.email}</strong>
      </p>
      <Field label="New password" hint="At least 12 characters." error={errors.password}>
        {(field) => (
          <Input
            {...field}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => {
              setPasswordValue(event.target.value);
            }}
          />
        )}
      </Field>
      <Field label="Type it again" error={errors.confirmPassword}>
        {(field) => (
          <Input
            {...field}
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
            }}
          />
        )}
      </Field>
      {setPassword.error ? (
        <p role="alert" className="text-sm text-destructive">
          {setPassword.error.message}
        </p>
      ) : null}
      <Button type="submit" disabled={setPassword.isPending || setPassword.isSuccess}>
        {setPassword.isPending || setPassword.isSuccess ? "Saving…" : "Save and continue"}
      </Button>
    </form>
  );
}
