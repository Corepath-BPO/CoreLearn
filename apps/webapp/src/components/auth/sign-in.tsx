"use client";

import { useSyncExternalStore } from "react";

import { Skeleton } from "@corelearn/ui/components/skeleton";

import { FrontDoorSignInForm } from "@/components/auth/front-door-sign-in-form";
import { LoginForm } from "@/components/auth/login-form";
import { useAddress } from "@/lib/use-address";

/**
 * The sign-in page: an organisation's own, or the bare domain's front door,
 * which takes people to theirs. Nothing until it is known which, so the wrong
 * form never shows for a moment and then swaps.
 *
 * Nothing until hydrated, either. The server cannot know which, so it renders
 * the placeholder; this sits inside the page's Suspense boundary, which
 * hydrates after the rest, by when the browser may already know — and a first
 * render that disagreed with the server's HTML would be thrown away and
 * redone. Hydrating as the placeholder and then deciding keeps them agreed.
 */
export function SignIn() {
  const address = useAddress();
  const hydrated = useSyncExternalStore(neverChanges, isBrowser, isServer);

  if (!hydrated || address === "pending") {
    return (
      <div className="space-y-6" aria-busy>
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  return address === "front-door" ? <FrontDoorSignInForm /> : <LoginForm />;
}

const neverChanges = () => () => undefined;
const isBrowser = () => true;
const isServer = () => false;
