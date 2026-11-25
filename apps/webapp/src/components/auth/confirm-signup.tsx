"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useConfirmSignup } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { Skeleton } from "@corelearn/ui/components/skeleton";

/**
 * Following the link from the sign-up email.
 *
 * Opening it is the confirmation: the page sends the token as soon as it
 * loads. That proves the address and no more — the organisation is created
 * when CoreLearn's staff approve the request, and the person is emailed then
 * (DECISIONS 230). So this page ends by saying what was asked for and what
 * happens next, rather than by taking anybody anywhere.
 */
export function ConfirmSignup({ token }: { token: string }) {
  const confirm = useConfirmSignup();
  const sent = useRef(false);

  useEffect(() => {
    // Once, even under Strict Mode's double effects: the token works once,
    // and a second request would answer "already used" over the success.
    if (sent.current) return;
    sent.current = true;
    confirm.mutate({ token });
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

  if (confirm.data) {
    return (
      <div className="space-y-4" role="status">
        <h2 className="font-display text-xl text-balance">
          Email confirmed. We&rsquo;re reviewing your request.
        </h2>
        <p className="text-sm text-pretty">
          You asked to set up{" "}
          <strong className="font-semibold">{confirm.data.organisationName}</strong> at{" "}
          <strong className="font-semibold">{confirm.data.address}</strong>.
        </p>
        <p className="text-sm text-pretty text-muted-foreground">
          Somebody at CoreLearn will look at it shortly. We&rsquo;ll email{" "}
          <span className="text-foreground">{confirm.data.email}</span> as soon as it is
          ready, and you can then sign in with the password you chose.
        </p>
        <p className="text-sm text-muted-foreground">You can close this page.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4" aria-busy>
      <h2 className="font-display text-xl" role="status">
        Confirming your email…
      </h2>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
