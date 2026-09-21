"use client";

import { ArrowSquareOut } from "@phosphor-icons/react/dist/ssr";
import type { EmbedContent } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

const ASPECT: Record<EmbedContent["aspectRatio"], string> = {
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
 * Completion is manual — there is no reliable way to know when someone has
 * finished with a page we do not control, and guessing would either mark it
 * done too early or never.
 */
export function UnitEmbed({
  content,
  title,
  onComplete,
  alreadyComplete,
}: {
  content: EmbedContent;
  title: string;
  onComplete: () => void;
  alreadyComplete: boolean;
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
        {!alreadyComplete ? (
          <Button onClick={onComplete}>Mark as done</Button>
        ) : (
          <p className="text-sm text-muted-foreground">You have finished this one.</p>
        )}
        <Button variant="ghost" size="sm" asChild>
          <a href={content.embedUrl} target="_blank" rel="noopener noreferrer">
            Open in a new tab
            <ArrowSquareOut weight={ICON_WEIGHT} />
          </a>
        </Button>
      </div>
    </div>
  );
}
