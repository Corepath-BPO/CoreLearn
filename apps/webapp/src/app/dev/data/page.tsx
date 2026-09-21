import type { Metadata } from "next";

import { Section } from "@/features/dev/section";
import { MockLayerProbe } from "@/features/dev/mock-layer-probe";

export const metadata: Metadata = {
  title: "Mock data layer",
  description: "Live output from MockApiClient, through the real hooks.",
};

export default function DataPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="pb-6">
        <p className="text-sm font-medium text-primary-strong">Milestone 2</p>
        <h1 className="mt-1 font-display text-4xl">Mock data layer</h1>
        <p className="mt-3 max-w-reading text-base text-muted-foreground">
          Everything below comes through the same TanStack Query hooks the real screens
          will use, from MockApiClient. Use the toolbar in the bottom-left to change
          persona, slow requests down, break the next one, or empty every list — each
          panel reacts on its own, which is the point.
        </p>
      </header>

      <Section
        title="Live output"
        note="Each panel is an independent query, so you can watch loading, error and empty states arrive separately."
      >
        <MockLayerProbe />
      </Section>
    </main>
  );
}
