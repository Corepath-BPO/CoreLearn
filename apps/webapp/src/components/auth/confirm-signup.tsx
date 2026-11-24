"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useConfirmSignup } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { Skeleton } from "@corelearn/ui/components/skeleton";

/**
 * Following the link from the sign-up email.
 *
 * Opening it is the confirmation: the page sends the token as soon as it
 * loads, the organisation is created, and its administrator lands in it
 * signed in. This page is on the new organisation's own address, which is
 * where the session has to be set.
 */
export function ConfirmSignup({ token }: { token: string }) {
  const router = useRouter();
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
        onSuccess: () => {
          // Confirming cleared everything cached, including the 404 the shell
          // got for an organisation that did not exist yet; the admin pages
          // load its name and colours afresh.
          router.replace("/admin");
        },
      },
    );
  }, [confirm, router, token]);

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
      <h2 className="font-display text-xl">Creating your organisation…</h2>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
