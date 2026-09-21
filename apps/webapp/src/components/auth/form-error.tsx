"use client";

import { Warning } from "@phosphor-icons/react/dist/ssr";
import { ApiClientError } from "@corelearn/api-client";

import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

/**
 * The form-level error banner.
 *
 * Errors say what happened and how to fix it, and never apologise. Rendered as
 * an alert so it is announced the moment it appears, which matters because it
 * usually appears well below where the person is looking.
 */
export function FormError({ error }: { error: Error | null }) {
  if (!error) return null;

  // Field-level problems are shown on the fields themselves.
  if (error instanceof ApiClientError && error.code === "VALIDATION_FAILED") return null;

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-card border border-destructive/35 bg-destructive/5 px-3 py-2.5"
    >
      <Warning
        size={18}
        weight={ICON_WEIGHT}
        aria-hidden
        className="mt-0.5 shrink-0 text-destructive"
      />
      <p className="text-sm text-pretty">{error.message}</p>
    </div>
  );
}
