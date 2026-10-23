"use client";

import { usePathname } from "next/navigation";
import { ApiClientError } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { ErrorIllustration } from "@corelearn/ui/components/illustrations";

import { signInPathFor } from "@/lib/sign-in-redirect";
import { useProductName } from "@/lib/use-product-name";

/**
 * Shown when the session itself cannot be loaded.
 *
 * Without a session there is no shell to render around the problem, so this
 * takes the whole page. It says what happened and what to do, and never
 * apologises — per the voice rules.
 */
export function ShellError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  // Falls back to the vendor's name, which on a shell that could not load is
  // the truthful answer: the tenant is exactly what we failed to fetch.
  const productName = useProductName();
  /*
   * The proxy only catches a missing cookie. An expired one gets this far,
   * and the person should land back on the lesson they were in, not on home.
   * The path alone: the query string would need a Suspense boundary around a
   * screen that exists because nothing else could render.
   */
  const pathname = usePathname();
  const isAuth =
    error instanceof ApiClientError &&
    (error.code === "UNAUTHENTICATED" || error.status === 401);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg items-center px-4">
      <EmptyState
        illustration={<ErrorIllustration />}
        title={isAuth ? "Your session has ended" : `${productName} could not load`}
        body={isAuth ? "Sign in again to pick up where you left off." : error.message}
        action={
          isAuth ? (
            <Button asChild>
              <a href={signInPathFor(pathname, "")}>Sign in</a>
            </Button>
          ) : (
            <Button onClick={onRetry}>Try again</Button>
          )
        }
      />
    </main>
  );
}
