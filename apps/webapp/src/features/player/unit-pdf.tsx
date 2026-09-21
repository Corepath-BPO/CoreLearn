"use client";

import { Suspense, lazy, useEffect, useState } from "react";
import { CaretLeft, CaretRight, DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import type { PdfContent } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

/**
 * pdf.js is large and only PDF units need it, so the viewer is split out and
 * loaded on demand — the same reasoning as the Tiptap editor.
 */
const PdfViewer = lazy(() => import("@/features/player/pdf-viewer"));

export function UnitPdf({
  content,
  onComplete,
  alreadyComplete,
}: {
  content: PdfContent;
  onComplete: () => void;
  alreadyComplete: boolean;
}) {
  const [page, setPage] = useState(1);

  // Reaching the last page is what counts as having read it.
  useEffect(() => {
    if (!alreadyComplete && page >= content.pageCount) onComplete();
  }, [alreadyComplete, content.pageCount, onComplete, page]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => {
              setPage((current) => Math.max(1, current - 1));
            }}
            disabled={page <= 1}
            aria-label="Previous page"
          >
            <CaretLeft />
          </Button>
          <p className="text-sm tabular-nums" aria-live="polite">
            Page {page} of {content.pageCount}
          </p>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => {
              setPage((current) => Math.min(content.pageCount, current + 1));
            }}
            disabled={page >= content.pageCount}
            aria-label="Next page"
          >
            <CaretRight />
          </Button>
        </div>

        {content.downloadable ? (
          <Button variant="outline" size="sm" asChild>
            <a href={content.fileUrl} download>
              <DownloadSimple weight={ICON_WEIGHT} />
              Download
            </a>
          </Button>
        ) : null}
      </div>

      <div className="flex justify-center rounded-card border border-border bg-muted p-4">
        <Suspense fallback={<Skeleton className="h-[640px] w-full max-w-2xl" />}>
          <PdfViewer fileUrl={content.fileUrl} page={page} />
        </Suspense>
      </div>
    </div>
  );
}
