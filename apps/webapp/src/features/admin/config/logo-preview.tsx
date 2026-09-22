"use client";

import { useState } from "react";
import { Warning } from "@phosphor-icons/react/dist/ssr";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

/**
 * Whether the address actually resolves to a picture.
 *
 * The header falls back to the CoreLearn mark when a logo fails to load,
 * quietly and on purpose — a broken-image icon on every screen is worse than
 * the wrong mark. But somewhere has to say it out loud, and this is the only
 * screen where it can be fixed.
 *
 * Both surfaces are shown, because a logo drawn for a white background
 * disappears on a tinted one, and the header is not the same colour as the
 * card underneath it.
 */
export function LogoPreview({ url }: { url: string | null }) {
  const [broken, setBroken] = useState<string | null>(null);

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
          onError={() => {
            setBroken(url);
          }}
        />
        <span className="text-sm text-muted-foreground">On a card</span>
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
        <span className="text-sm text-muted-foreground">On a sunken area</span>
      </div>
    </div>
    /* eslint-enable @next/next/no-img-element */
  );
}
