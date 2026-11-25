"use client";

import type { ReactNode } from "react";
import { ApiClientError, useTenant } from "@corelearn/api-client";
import { ORGANISATION_SUSPENDED } from "@corelearn/contracts";

/**
 * One page for a suspended organisation, instead of a screen of failures.
 *
 * CoreLearn's staff can suspend an organisation from the console. From then
 * on the API answers every request at its address with one code, signed in
 * or not; without this, each screen would show its own "could not load" and
 * none of them would say why. The reason staff recorded is never sent here.
 * See docs/DECISIONS.md 229.
 */
export function SuspendedGate({ children }: { children: ReactNode }) {
  const tenant = useTenant();

  const suspended =
    tenant.error instanceof ApiClientError &&
    tenant.error.code === ORGANISATION_SUSPENDED;
  if (!suspended) return <>{children}</>;

  const site = process.env.NEXT_PUBLIC_SITE_URL;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-4 rounded-hero border border-border bg-card p-8 shadow-raised">
        <h1 className="font-display text-2xl text-balance">
          This organisation&rsquo;s CoreLearn is suspended
        </h1>
        <p className="text-pretty text-muted-foreground">
          Nobody can sign in here for now. Courses, progress and certificates are all
          kept, and come back as they were when it is restored.
        </p>
        <p className="text-pretty text-muted-foreground">
          If you run this organisation, contact CoreLearn to restore it.
        </p>
        {site ? (
          <a
            href={`${site.replace(/\/+$/, "")}/contact`}
            className="flex min-h-11 items-center justify-center rounded-md bg-foreground px-4 font-semibold text-background outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Contact CoreLearn
          </a>
        ) : null}
      </div>
    </main>
  );
}
