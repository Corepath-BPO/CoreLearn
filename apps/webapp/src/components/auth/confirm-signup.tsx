"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useConfirmSignup } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { Skeleton } from "@corelearn/ui/components/skeleton";

import { handoffUrl } from "@/lib/sign-in-redirect";

/**
 * Following the link from the sign-up email.
 *
 * Opening it is the confirmation: the page sends the token as soon as it
 * loads, and the organisation is created. The page is on the front door, not
 * the new organisation's address, which has no certificate until the
 * organisation exists (DECISIONS 227); so the answer is a handoff, and the
 * administrator goes on to that address, which signs them in and opens its
 * admin pages, as after signing in on the front door (DECISIONS 212).
 */
export function ConfirmSignup({ token }: { token: string }) {
  const confirm = useConfirmSignup();
  const sent = useRef(false);

  useEffect(() => {
    // Once, even under Strict Mode's double effects: the token works once,
    // and a second request would answer "already used" over the success.
    if (sent.current) return;
    sent.current = true;
    confirm.mutate(
      { token },
      {
        onSuccess: (answer) => {
          // A whole page load, to another origin: the cookie is that address's.
          window.location.assign(
            handoffUrl(answer.organisation.url, answer.token, "/admin"),
          );
        },
      },
    );
  }, [confirm, token]);

  if (confirm.error) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="font-display text-xl">That link did not work</h2>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            {confirm.error.message}
          </p>
        </div>
        <Button variant="outline" className="w-full" asChild>
          <Link href="/signup">Sign up again</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4" aria-busy>
      <h2 className="font-display text-xl" role="status">
        {confirm.data
          ? `Taking you to ${new URL(confirm.data.organisation.url).host}…`
          : "Creating your organisation…"}
      </h2>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
