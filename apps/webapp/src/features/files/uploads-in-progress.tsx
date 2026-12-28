"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

/**
 * How many uploads are running inside a form, for the form to wait on.
 *
 * An upload is part of the form it sits in even before it has finished: the
 * lesson it is for has nowhere to put the file until it has an address. A
 * form that did not know left Save on and leaving unguarded, so a video
 * that was still going up was saved as no video, or lost with the page.
 * COR-29 F04.
 */
type Report = (delta: 1 | -1) => void;

const UploadsInProgress = createContext<Report | null>(null);

/** Wraps the form's fields; give it the `report` from `useUploadCount`. */
export const UploadsReport = UploadsInProgress.Provider;

/** For the form: how many are running, and what its fields report to. */
export function useUploadCount(): { uploading: number; report: Report } {
  const [uploading, setUploading] = useState(0);
  const report = useCallback<Report>((delta) => {
    setUploading((count) => Math.max(0, count + delta));
  }, []);
  return { uploading, report };
}

/**
 * For an upload control: counted while `running`. Uncounted when it stops,
 * or when the control goes away, since the upload goes with it.
 */
export function useReportUpload(running: boolean): void {
  const report = useContext(UploadsInProgress);
  useEffect(() => {
    if (!running || !report) return;
    report(1);
    return () => {
      report(-1);
    };
  }, [running, report]);
}
