"use client";

import { useState } from "react";
import { Warning } from "@phosphor-icons/react/dist/ssr";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { measureLogo, rememberLogoShape, useLogoShape } from "@/lib/logo-shape";

/**
 * Whether the address actually resolves to a picture.
 *
 * The header falls back to the CoreLearn mark when a logo fails to load,
 * quietly and on purpose — a broken-image icon on every screen is worse than
 * the wrong mark. But somewhere has to say it out loud, and this is the only
 * screen where it can be fixed.
 *
 * Three surfaces, because a logo is a picture we do not control and it has
 * to survive all of them. One drawn for white disappears on a tint, and the
 * header is not the same colour as the card underneath it — and a navy
 * wordmark that reads perfectly in daylight is a smudge on the dark theme.
 *
 * The dark row is forced with `data-theme` on the element itself rather than
 * with hardcoded colours. The tokens are scoped to that attribute and
 * inherited, so a subtree can be rendered in the other palette by asking for
 * it, which is worth more than a swatch of approximately the right greys.
 */
export function LogoPreview({
  url,
  square = false,
}: {
  url: string | null;
  /** Say so when the picture is not roughly square. Advice, not a rule. */
  square?: boolean;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const [ratio, setRatio] = useState<number | null>(null);
  const shape = useLogoShape(url);

  if (url === null) return null;

  if (broken === url) {
    return (
      <p
        role="alert"
        className="mt-3 flex items-start gap-1.5 text-sm text-pretty text-destructive"
      >
        <Warning size={14} weight={ICON_WEIGHT} aria-hidden className="mt-0.5 shrink-0" />
        Nothing loaded from that address. Saving it would leave the CoreLearn mark showing
        everywhere.
      </p>
    );
  }

  // A fifth out from square, which lets a mark with a little padding through
  // and catches the wordmark somebody has pasted into the wrong box.
  const lopsided = square && ratio !== null && (ratio > 1.2 || ratio < 1 / 1.2);

  return (
    /* eslint-disable @next/next/no-img-element --
       The same call as TenantLogo, for the same reasons: this previews an
       address somebody just typed, and routing it through the image
       optimiser would mean our server fetching it on their behalf. */
    <div className="mt-3 max-w-lg overflow-hidden rounded-card border border-border">
      <div className="flex items-center gap-4 bg-card p-4">
        <img
          src={url}
          alt="Your logo"
          className="h-8 w-auto max-w-44 object-contain"
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            // An SVG with no intrinsic size reports zero; nothing to judge.
            if (naturalWidth > 0 && naturalHeight > 0) {
              setRatio(naturalWidth / naturalHeight);
            }
            // Laid out exactly as the header lays it out, so the header can
            // take the shape from here and be right on its first paint after
            // saving.
            if (!square) rememberLogoShape(url, measureLogo(event.currentTarget));
          }}
          onError={() => {
            setBroken(url);
          }}
        />
        <span className="text-sm text-muted-foreground">On white</span>
      </div>
      <div className="flex items-center gap-4 border-t border-border bg-muted p-4">
        <img
          src={url}
          alt=""
          className="h-8 w-auto max-w-44 object-contain"
          onError={() => {
            setBroken(url);
          }}
        />
        <span className="text-sm text-muted-foreground">On grey</span>
      </div>
      <div
        data-theme="dark"
        className="flex items-center gap-4 border-t border-border bg-background p-4"
      >
        <img
          src={url}
          alt=""
          className="h-8 w-auto max-w-44 object-contain"
          onError={() => {
            setBroken(url);
          }}
        />
        <span className="text-sm text-muted-foreground">In dark mode</span>
      </div>

      {lopsided ? (
        <p className="border-t border-border bg-card px-4 py-3 text-sm text-pretty text-muted-foreground">
          {/*
            Not an error. It will be saved and it will render — letterboxed
            into a square slot, which is a perfectly ordinary thing to want
            and usually a sign somebody has pasted the wide logo in here.
          */}
          That picture is {ratio !== null && ratio > 1 ? "wider than" : "taller than"} it
          is {ratio !== null && ratio > 1 ? "tall" : "wide"}. A mark is shown in a square
          slot, so a square one fills it.
        </p>
      ) : null}

      {!square && shape !== null ? (
        <p className="border-t border-border bg-card px-4 py-3 text-sm text-pretty text-muted-foreground">
          {shape === "wide"
            ? "It's wide, so the header shows it on its own. It should spell out your name."
            : "It's close to square, so the header shows your platform name beside it."}
        </p>
      ) : null}
    </div>
    /* eslint-enable @next/next/no-img-element */
  );
}
