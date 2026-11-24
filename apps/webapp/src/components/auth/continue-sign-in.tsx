"use client";

import { useEffect, useRef } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRedeemHandoff } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { Skeleton } from "@corelearn/ui/components/skeleton";

import { readHandoff, safeReturnPath } from "@/lib/sign-in-redirect";

/**
 * The far end of signing in on the bare domain, at the organisation's own
 * address — the only place its session cookie can be set.
 *
 * The handoff arrives in the fragment, is taken out of the address bar before
 * anything else happens, and is traded for a session; then on to wherever the
 * person was going. See DECISIONS 212.
 */
export function ContinueSignIn() {
  const router = useRouter();
  const redeem = useRedeemHandoff();
  const sent = useRef(false);

  useEffect(() => {
    // Once, even under Strict Mode's double effects: the token works once,
    // and a second request would answer "expired" over the success.
    if (sent.current) return;
    sent.current = true;

    const { token, next } = readHandoff(window.location.hash);
    // Spent or not, a credential has no business staying in the address bar,
    // or in the history entry the back button returns to.
    window.history.replaceState(null, "", window.location.pathname);

    // Nothing to trade: somebody opened this page by hand.
    if (!token) {
      router.replace("/login");
      return;
    }

    redeem.mutate(
      { token },
      {
        onSuccess: () => {
          // A checked string rather than a typed route: it came from the
          // address bar, and safeReturnPath is what makes it a path of ours.
          router.replace(safeReturnPath(next) as Route);
        },
      },
    );
  }, [redeem, router]);

  if (redeem.error) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="font-display text-xl">That did not sign you in</h2>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            {redeem.error.message}
          </p>
        </div>
        <Button className="w-full" asChild>
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4" aria-busy>
      <h2 className="font-display text-xl" role="status">
        Signing you in…
      </h2>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
