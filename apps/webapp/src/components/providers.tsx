"use client";

import { useMemo, type ReactNode } from "react";
import { ApiClientProvider, HttpApiClient } from "@corelearn/api-client";

import { BrandTheme } from "@/components/brand-theme";
import { DocumentTitle } from "@/components/document-title";
import { MotionPreference } from "@/components/motion-preference";
import { SuspendedGate } from "@/components/suspended-gate";
import { ThemePreference } from "@/components/theme-preference";

/**
 * The single place the app decides which ApiClient it runs against.
 *
 * `NEXT_PUBLIC_API_URL` decides. Set, the app talks to the real API; unset, it
 * falls back to MockApiClient, which is what keeps the interface reviewable on
 * a laptop with no Docker and no database — the way every screen in this app
 * was designed.
 *
 * An environment variable rather than a build-time switch, so the same bundle
 * can be pointed at a local API, a staging one or production. It is read once
 * and memoised: rebuilding the client on every render would throw away
 * TanStack Query's cache along with it.
 */
export function Providers({ children }: { children: ReactNode }) {
  const client = useMemo(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    return apiUrl ? new HttpApiClient(sameOriginApiPath(apiUrl)) : undefined;
  }, []);

  return (
    <ApiClientProvider client={client}>
      <BrandTheme />
      <DocumentTitle />
      <MotionPreference />
      <ThemePreference />
      <SuspendedGate>{children}</SuspendedGate>
    </ApiClientProvider>
  );
}

/**
 * `http://localhost:4000/api/v1` → `/api/v1`.
 *
 * The browser talks to the API through this app's own origin, and
 * next.config.ts forwards `/api/v1` to the address the variable names. Each
 * organisation is a subdomain, and the API learns which from the host the
 * request arrived at — so a request sent straight to the API's own address
 * would arrive at no organisation at all, and its session cookie would be
 * shared by all of them. See docs/DECISIONS.md 193.
 */
export function sameOriginApiPath(apiUrl: string): string {
  if (apiUrl.startsWith("/")) return apiUrl;
  return new URL(apiUrl).pathname.replace(/\/+$/, "");
}
