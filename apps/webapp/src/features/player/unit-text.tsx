"use client";

import { useEffect, useRef } from "react";
import type { TextContent } from "@corelearn/contracts";

/**
 * A reading unit.
 *
 * Completion is "reached the end", detected with an IntersectionObserver on a
 * sentinel after the last paragraph rather than a scroll listener — a short
 * lesson that fits on screen is complete immediately, which is correct and
 * which a scroll handler would get wrong by waiting for a scroll that never
 * comes.
 *
 * The HTML is authored in the course builder, so it is our own content rather
 * than arbitrary input.
 */
export function UnitText({
  content,
  onComplete,
  alreadyComplete,
}: {
  content: TextContent;
  onComplete: () => void;
  alreadyComplete: boolean;
}) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const hasCompleted = useRef(alreadyComplete);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || hasCompleted.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || hasCompleted.current) continue;
          hasCompleted.current = true;
          onComplete();
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );

    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [onComplete]);

  return (
    <article>
      <div
        className="max-w-reading text-reading [&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-4 [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-2xl [&_li]:my-1 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-4 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6"
        // Authored in the course builder, not user-submitted.
        dangerouslySetInnerHTML={{ __html: content.html }}
      />
      <div ref={sentinelRef} aria-hidden className="h-px" />
    </article>
  );
}
