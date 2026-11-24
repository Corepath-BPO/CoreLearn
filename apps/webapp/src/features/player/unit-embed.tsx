"use client";

import { ArrowSquareOut } from "@phosphor-icons/react/dist/ssr";
import type { EmbedBlock } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

const ASPECT: Record<EmbedBlock["aspectRatio"], string> = {
  "16/9": "aspect-video",
  "4/3": "aspect-4/3",
  "1/1": "aspect-square",
};

/**
 * An embedded page.
 *
 * Sandboxed: the embed may be any third-party page an author pasted in, so it
 * gets scripts and its own origin to function, and nothing else. No
 * `allow-same-origin` alongside `allow-scripts`, because together they let the
 * frame reach back out of the sandbox.
 *
 * There is no reliable way to know when someone has finished with a page we
 * do not control, so a lesson page that leads with an embed is finished by
 * hand, with the player's Mark complete.
 */
export function UnitEmbed({
  content,
  title,
}: {
  content: Pick<EmbedBlock, "embedUrl" | "aspectRatio">;
  title: string;
}) {
  return (
    <div className="space-y-4">
      <div
        className={cn(
          "overflow-hidden rounded-card border border-border",
          ASPECT[content.aspectRatio],
        )}
      >
        <iframe
          src={content.embedUrl}
          title={title}
          className="size-full"
          sandbox="allow-scripts allow-popups allow-forms"
          referrerPolicy="no-referrer"
          loading="lazy"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" asChild className="-ml-3">
          <a href={content.embedUrl} target="_blank" rel="noopener noreferrer">
            Open in a new tab
            <ArrowSquareOut weight={ICON_WEIGHT} />
          </a>
        </Button>
      </div>
    </div>
  );
}
