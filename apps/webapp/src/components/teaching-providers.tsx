"use client";

import { useMemo, type ReactNode } from "react";
import { ApiClientProvider, HttpApiClient } from "@corelearn/api-client";

import { sameOriginApiPath } from "@/components/providers";
import { AreaProvider } from "@/lib/area";

/**
 * The instructor area's own client and cache, inside the app's.
 *
 * Its requests carry the teaching view, so the API answers with the courses
 * the viewer teaches; and its cache is its own, so a course list fetched here
 * is never shown in administration or the other way round. On the mock it
 * shares the app's data and settings. See docs/DECISIONS.md 216.
 */
export function TeachingProviders({ children }: { children: ReactNode }) {
  const client = useMemo(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    return apiUrl
      ? new HttpApiClient(sameOriginApiPath(apiUrl), { view: "teaching" })
      : undefined;
  }, []);

  return (
    <ApiClientProvider client={client} view="teaching">
      <AreaProvider area="teach">{children}</AreaProvider>
    </ApiClientProvider>
  );
}
