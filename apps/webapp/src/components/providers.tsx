"use client";

import type { ReactNode } from "react";
import { ApiClientProvider } from "@corelearn/api-client";

/**
 * The single place the app decides which ApiClient it runs against.
 *
 * Today that is MockApiClient, supplied by default. Phase 2 passes
 * `client={new HttpApiClient()}` here and nothing else in the app changes.
 */
export function Providers({ children }: { children: ReactNode }) {
  return <ApiClientProvider>{children}</ApiClientProvider>;
}
