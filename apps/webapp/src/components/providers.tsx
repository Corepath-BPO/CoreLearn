"use client";

import type { ReactNode } from "react";
import { ApiClientProvider } from "@corelearn/api-client";

import { BrandTheme } from "@/components/brand-theme";
import { DocumentTitle } from "@/components/document-title";
import { MotionPreference } from "@/components/motion-preference";
import { ThemePreference } from "@/components/theme-preference";

/**
 * The single place the app decides which ApiClient it runs against.
 *
 * Today that is MockApiClient, supplied by default. Phase 2 passes
 * `client={new HttpApiClient()}` here and nothing else in the app changes.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ApiClientProvider>
      <BrandTheme />
      <DocumentTitle />
      <MotionPreference />
      <ThemePreference />
      {children}
    </ApiClientProvider>
  );
}
