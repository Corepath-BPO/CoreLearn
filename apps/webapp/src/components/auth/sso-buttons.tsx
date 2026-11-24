"use client";

import { useState } from "react";
import { GoogleLogo, MicrosoftOutlookLogo } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

/**
 * Google and Microsoft sign-in.
 *
 * Both say what they are and then say they are not ready, rather than
 * pretending to work. SSO is on the roadmap but not in the MVP, and a button
 * that silently does nothing is worse than one that tells you why.
 *
 * On the bare domain there is no organisation to have switched it on. When SSO
 * comes, its callback lives there — Google and Microsoft want one fixed
 * address — and hands off as signing in with a password does (DECISIONS 212).
 */
export function SsoButtons({ frontDoor = false }: { frontDoor?: boolean }) {
  const [notice, setNotice] = useState<string | null>(null);
  const here = frontDoor ? "" : " for this organization";

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setNotice(`Google sign-in is not switched on${here} yet.`);
          }}
        >
          <GoogleLogo weight={ICON_WEIGHT} />
          Google
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setNotice(`Microsoft sign-in is not switched on${here} yet.`);
          }}
        >
          <MicrosoftOutlookLogo weight={ICON_WEIGHT} />
          Microsoft
        </Button>
      </div>

      {notice ? (
        <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
          {notice} Use your email and password for now.
        </p>
      ) : null}
    </div>
  );
}
