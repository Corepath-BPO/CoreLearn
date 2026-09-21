"use client";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { ErrorIllustration } from "@corelearn/ui/components/illustrations";

/**
 * Errors say what happened and how to recover, and never apologise. The retry
 * is the point — most of these are transient.
 */
export function HomeError({
  error,
  onRetry,
  title = "Your learning could not load",
}: {
  error: Error;
  onRetry: () => void;
  title?: string;
}) {
  return (
    <EmptyState
      illustration={<ErrorIllustration />}
      title={title}
      body={error.message}
      action={<Button onClick={onRetry}>Try again</Button>}
    />
  );
}
