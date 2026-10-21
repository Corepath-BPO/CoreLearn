"use client";

import { useMemo, type ReactNode } from "react";
import { ApiClientProvider, HttpApiClient } from "@corelearn/api-client";

import { BrandTheme } from "@/components/brand-theme";
import { DocumentTitle } from "@/components/document-title";
import { MotionPreference } from "@/components/motion-preference";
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
    const baseUrl = process.env.NEXT_PUBLIC_API_URL;
    return baseUrl ? new HttpApiClient(baseUrl) : undefined;
  }, []);

  return (
    <ApiClientProvider client={client}>
      <BrandTheme />
      <DocumentTitle />
      <MotionPreference />
      <ThemePreference />
      {children}
    </ApiClientProvider>
  );
}
