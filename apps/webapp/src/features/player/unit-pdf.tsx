"use client";

import { Suspense, lazy } from "react";
import type { PdfBlock } from "@corelearn/contracts";

import { Skeleton } from "@corelearn/ui/components/skeleton";

/**
 * pdf.js is large and only PDF parts need it, so the viewer is split out and
 * loaded on demand — the same reasoning as the Tiptap editor.
 */
const PdfViewer = lazy(() => import("@/features/player/pdf-viewer"));

/**
 * A PDF part's viewer: page thumbnails down the side, the page, and floating
 * controls to turn pages, zoom, fit the width and go full screen.
 *
 * Going on from a PDF is the player's business, and it lets the learner go
 * on at once (DECISIONS 273); this only shows the document. Download, when
 * the author allows it, is on the file card above.
 */
export function UnitPdf({
  content,
  fill = false,
}: {
  content: Pick<PdfBlock, "fileUrl" | "pageCount">;
  /** The document has the screen to itself: take what the window has left. */
  fill?: boolean;
}) {
  return (
    <Suspense
      fallback={<Skeleton className="h-[min(780px,78dvh)] w-full rounded-[20px]" />}
    >
      <PdfViewer fileUrl={content.fileUrl} pageCount={content.pageCount} fill={fill} />
    </Suspense>
  );
}
