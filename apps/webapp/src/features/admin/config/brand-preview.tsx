"use client";

import { useMemo } from "react";
import { deriveBrandTokens, LIGHT_SURFACES } from "@corelearn/ui/lib/brand";
import { contrastRatio } from "@corelearn/ui/lib/color";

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
  // The same surface the derivation measured against, rather than a copy of
  // it: the number shown has to be the number that was guaranteed.
  const textRatio = contrastRatio(tokens.primaryStrong, LIGHT_SURFACES.background);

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
        {adjusted ? (
          <>
            Buttons and fills use <code className="font-mono">{tokens.primary}</code>{" "}
            exactly. Text and focus rings use{" "}
            <code className="font-mono">{tokens.primaryStrong}</code> — the closest shade
            of it that stays readable, at {textRatio.toFixed(1)}:1 against the page.
          </>
        ) : (
          <>
            Your colour is dark enough to use everywhere, including as text, at{" "}
            {textRatio.toFixed(1)}:1 against the page.
          </>
        )}
      </p>
    </div>
  );
}
