"use client";

import { useMemo } from "react";
import { deriveBrandTokens } from "@corelearn/ui/lib/brand";

/**
 * What the colour you typed will actually look like.
 *
 * An organisation picks a hex from a brand guideline, and the guideline has
 * nothing to say about contrast. A pale yellow is a perfectly good fill and an
 * illegible link, so the palette darkens it for text — and an administrator
 * who is not shown that will report it as a bug, or worse, keep nudging the
 * hex until the *text* looks right and the buttons come out wrong.
 *
 * So the derived colours are shown, with the adjustment named and measured.
 * The swatches are inline styles rather than tokens on purpose: this is a
 * preview of a palette that is not applied yet.
 */
export function BrandPreview({ brandColor }: { brandColor: string }) {
  const tokens = useMemo(() => deriveBrandTokens(brandColor), [brandColor]);

  const adjusted = tokens.primaryStrong !== tokens.primary;

  return (
    <div className="mt-3 max-w-lg rounded-card border border-border p-4">
      <p className="pb-3 text-sm font-medium">How it will look</p>

      <div className="flex flex-wrap items-center gap-3">
        <span
          className="inline-flex h-9 items-center rounded-control px-4 text-sm font-medium"
          style={{ backgroundColor: tokens.primary, color: tokens.primaryForeground }}
        >
          A button
        </span>

        <span
          className="text-sm font-medium underline underline-offset-4"
          style={{ color: tokens.primaryStrong }}
        >
          A link
        </span>

        <span
          className="inline-flex h-9 items-center rounded-control px-4 text-sm"
          style={{
            backgroundColor: tokens.primarySoft,
            color: tokens.primarySoftForeground,
          }}
        >
          A selected row
        </span>
      </div>

      <p className="max-w-reading pt-3 text-sm text-pretty text-muted-foreground">
        {adjusted
          ? "Buttons use your colour exactly. Text and links use a slightly darker shade of it, so they stay easy to read."
          : "Your colour is dark enough to use everywhere, text included."}
      </p>
    </div>
  );
}
