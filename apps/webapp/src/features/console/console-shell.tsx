"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import {
  ConsoleClientProvider,
  useConsoleClientOrNull,
  useConsoleSession,
  useConsoleSignOut,
  useConsoleSignups,
} from "@corelearn/api-client";
import {
  hasStaffPermission,
  type ConsoleSession,
  type StaffPermission,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { cn } from "@corelearn/ui/lib/utils";

import { sameOriginApiPath } from "@/components/providers";
import { consoleHref, consoleSignInPathFor } from "@/lib/console";

/**
 * The console's frame: who is signed in, where they can go, and the page.
 *
 * Dark where every organisation's admin area is light, on purpose. The two
 * can be open in neighbouring tabs, and which one is in front should never
 * take reading to tell.
 */

/** Supplies the console's client. Null on the mock, where there is no API to ask. */
export function ConsoleProviders({ children }: { children: ReactNode }) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  return (
    <ConsoleClientProvider baseUrl={apiUrl ? sameOriginApiPath(apiUrl) : null}>
      <NeedsApi>{children}</NeedsApi>
    </ConsoleClientProvider>
  );
}

function NeedsApi({ children }: { children: ReactNode }) {
  if (useConsoleClientOrNull()) return <>{children}</>;
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-3 px-6">
      <h1 className="font-display text-2xl">The console needs the real API</h1>
      <p className="text-pretty text-muted-foreground">
        This app is running on demo data, and the console is about real organisations.
        Start the API and set NEXT_PUBLIC_API_URL to use it.
      </p>
    </main>
  );
}

type NavItem = {
  href: `/${string}`;
  label: string;
  requires: StaffPermission;
  exact?: boolean;
};

const NAV: readonly NavItem[] = [
  { href: "/", label: "Overview", requires: "organisation:view", exact: true },
  { href: "/signups", label: "Sign-up requests", requires: "signup:view" },
  { href: "/organisations", label: "Organisations", requires: "organisation:view" },
  { href: "/people", label: "People", requires: "people:view" },
  { href: "/pricing", label: "Pricing", requires: "pricing:view" },
  { href: "/staff", label: "Staff", requires: "staff:view" },
  { href: "/roles", label: "Roles", requires: "staff:view" },
  { href: "/audit", label: "Audit log", requires: "audit:view" },
];

export function ConsoleShell({ children }: { children: ReactNode }) {
  const session = useConsoleSession();
  const pathname = usePathname();

  // Nobody signed in: the proxy only catches a missing cookie, and an
  // expired one gets this far. A whole page load, so nothing stale survives.
  const signedOut = session.isSuccess && session.data === null;
  useEffect(() => {
    if (signedOut) window.location.assign(consoleSignInPathFor(pathname, ""));
  }, [signedOut, pathname]);

  if (session.error) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6">
        <h1 className="font-display text-2xl">The console could not load</h1>
        <p className="text-pretty text-muted-foreground">{session.error.message}</p>
        <div>
          <Button onClick={() => void session.refetch()}>Try again</Button>
        </div>
      </main>
    );
  }

  if (!session.data) {
    return (
      <div className="flex min-h-dvh" aria-busy>
        <div className="hidden w-60 bg-[#1a2014] md:block" />
        <div className="flex-1 space-y-4 p-10">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <ConsoleNav session={session.data} pathname={pathname} />
      <main className="min-w-0 flex-1 px-5 py-8 md:px-12 md:py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6">{children}</div>
      </main>
    </div>
  );
}

function ConsoleNav({
  session,
  pathname,
}: {
  session: ConsoleSession;
  pathname: string;
}) {
  const signOut = useConsoleSignOut();
  const items = NAV.filter((item) => hasStaffPermission(session, item.requires));

  return (
    <nav
      aria-label="Console"
      className="flex shrink-0 flex-col gap-6 bg-[#1a2014] px-4 py-5 text-[#e8ece3] md:sticky md:top-0 md:h-dvh md:w-60 md:py-6"
    >
      <div className="flex items-center gap-2.5 px-2">
        <span aria-hidden className="size-[30px] rounded-[9px] bg-[#7bc043]" />
        <div>
          <div className="font-display text-[17px] leading-tight font-bold">
            CoreLearn
          </div>
          <div className="text-[11px] tracking-[0.1em] text-[#a3ac99] uppercase">
            Console
          </div>
        </div>
      </div>

      <ul className="flex flex-row flex-wrap gap-1 md:flex-col">
        {items.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={consoleHref(item.href)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-[#7bc043]",
                  active
                    ? "bg-[#2c3622] font-semibold text-white"
                    : "text-[#d4dacb] hover:bg-[#232b1b] hover:text-white",
                )}
              >
                {item.label}
                {item.href === "/signups" ? <WaitingCount /> : null}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto flex flex-col gap-0.5 border-t border-[#2e3427] px-2 pt-4">
        <Link
          href={consoleHref("/security")}
          aria-current={pathname === "/security" ? "page" : undefined}
          className={cn(
            "-mx-2 flex min-h-11 flex-col justify-center rounded-lg px-2 outline-none focus-visible:ring-2 focus-visible:ring-[#7bc043]",
            pathname === "/security" ? "bg-[#2c3622]" : "hover:bg-[#232b1b]",
          )}
        >
          <span className="font-semibold text-white">
            {`${session.staff.firstName} ${session.staff.lastName}`.trim() ||
              session.staff.email}
          </span>
          <span className="text-[13px] text-[#a3ac99]">
            {session.staff.roleName} · Your security
          </span>
        </Link>
        <button
          type="button"
          className="mt-1 flex min-h-11 items-center self-start text-[13px] text-[#9fd66f] underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#7bc043] disabled:opacity-60"
          disabled={signOut.isPending}
          onClick={() => {
            signOut.mutate(undefined, {
              onSettled: () => {
                // A whole page load on purpose: nothing of the session that
                // just ended should survive in memory.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.assign("/login");
              },
            });
          }}
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}

/** How many sign-ups are waiting, beside the link to them. Nothing when none are. */
function WaitingCount() {
  const waiting = useConsoleSignups({ state: "PENDING" });
  const count = waiting.data?.length ?? 0;
  if (count === 0) return null;
  return (
    <span className="rounded-full bg-[#7bc043] px-2 py-px text-xs font-bold text-[#14200b]">
      <span className="sr-only">Waiting for review: </span>
      {count}
    </span>
  );
}

/** A page's title and what it is for, with room for its main action. */
export function ConsoleHeader({
  title,
  description,
  actions,
  above,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  above?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3">
      {above}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-balance">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 max-w-2xl text-pretty text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions}
      </div>
    </header>
  );
}

export type PillTone = "good" | "waiting" | "info" | "bad" | "quiet";

const PILL: Record<PillTone, string> = {
  good: "bg-primary-soft text-primary-soft-foreground",
  waiting: "bg-warning-soft text-warning-foreground",
  info: "bg-info-soft text-info-foreground",
  bad: "bg-destructive text-destructive-foreground",
  quiet: "bg-muted text-muted-foreground",
};

export function Pill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        PILL[tone],
      )}
    >
      {children}
    </span>
  );
}

/** A bordered surface: every table and panel in the console sits in one. */
export function Panel({
  children,
  className,
  ...rest
}: { children: ReactNode; className?: string } & React.ComponentProps<"section">) {
  return (
    <section
      className={cn("rounded-card border border-border bg-card", className)}
      {...rest}
    >
      {children}
    </section>
  );
}

/** A query that failed, with the way to ask again. */
export function ConsoleError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <Panel className="flex flex-col items-start gap-3 p-6" role="alert">
      <h2 className="font-display text-lg">That could not load</h2>
      <p className="text-pretty text-muted-foreground">{error.message}</p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </Panel>
  );
}

/** Something a mutation said, good or bad, under the control that caused it. */
export function Notice({
  tone,
  children,
}: {
  tone: "good" | "bad" | "waiting";
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "bad" ? "alert" : "status"}
      className={cn(
        "rounded-lg px-3 py-2 text-sm text-pretty",
        tone === "good" && "bg-primary-soft text-primary-soft-foreground",
        tone === "waiting" && "bg-warning-soft text-warning-foreground",
        tone === "bad" && "border border-destructive text-foreground",
      )}
    >
      {children}
    </p>
  );
}
