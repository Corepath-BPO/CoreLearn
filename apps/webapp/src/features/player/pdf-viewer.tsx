"use client";

import { useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

import { Skeleton } from "@corelearn/ui/components/skeleton";

import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";

/**
 * The pdf.js viewer itself. Only ever reached through the lazy boundary in
 * unit-pdf.tsx.
 *
 * The worker is pointed at the copy inside the installed pdfjs-dist rather
 * than a CDN: a CDN build that drifts from the installed version fails with an
 * unhelpful version-mismatch error, and it would put lesson content behind a
 * third party.
 */
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

export default function PdfViewer({ fileUrl, page }: { fileUrl: string; page: number }) {
  const [error, setError] = useState<string | null>(null);

  if (error) {
    return (
      <div className="py-12 text-center" role="alert">
        <p className="text-sm font-medium">This PDF could not be displayed</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <p className="mt-3 text-sm">
          <a
            href={fileUrl}
            download
            className="text-primary-strong underline underline-offset-4"
          >
            Download it instead
          </a>
        </p>
      </div>
    );
  }

  return (
    <Document
      file={fileUrl}
      loading={<Skeleton className="h-[640px] w-full max-w-2xl" />}
      onLoadError={(loadError) => {
        setError(loadError.message);
      }}
    >
      <Page
        pageNumber={page}
        width={680}
        loading={<Skeleton className="h-[640px] w-full max-w-2xl" />}
        className="shadow-raised"
      />
    </Document>
  );
}
