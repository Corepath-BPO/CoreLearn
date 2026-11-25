"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import {
  ApiClientError,
  useConsoleForgotPassword,
  useConsoleSignIn,
  useStaffSetPassword,
  useStaffTokenPreview,
} from "@corelearn/api-client";
import { StaffSetPasswordRequestSchema } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";

import { consoleDestination, consoleHref } from "@/lib/console";

/**
 * Signing in to the console, and the two pages that hand out a password.
 *
 * On the console's dark ground rather than an organisation's sign-in page:
 * somebody who lands here by mistake should see at once that it is not
 * theirs, and the first line under the heading says where theirs is.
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
        <p id={`${id}-error`} className="text-sm text-destructive">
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

export function ConsoleSignIn() {
  const signIn = useConsoleSignIn();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    signIn.mutate(
      { email: email.trim(), password },
      {
        onSuccess: () => {
          // A whole page load: the proxy sees the new cookie on the way in.
          window.location.assign(consoleDestination(params.get("next")));
        },
      },
    );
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

      <Button type="submit" disabled={signIn.isPending || signIn.isSuccess}>
        {signIn.isPending || signIn.isSuccess ? "Signing in…" : "Sign in"}
      </Button>
      <Link
        href={consoleHref("/forgot-password")}
        className="flex min-h-11 items-center self-center text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
      >
        Forgot your password?
      </Link>
    </form>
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
          way. It works for one hour.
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
      <Link
        href={consoleHref("/login")}
        className="flex min-h-11 items-center self-center text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
      >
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
        // A whole page load on purpose, so the proxy sees the new cookie.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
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
            ? "This finishes setting up your CoreLearn staff account and signs you in."
            : "Your other console sessions are signed out when you save it."}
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
        {setPassword.isPending || setPassword.isSuccess ? "Saving…" : "Save and sign in"}
      </Button>
    </form>
  );
}
