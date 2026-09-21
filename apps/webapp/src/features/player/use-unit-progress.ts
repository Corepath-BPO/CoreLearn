"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRecordProgress } from "@corelearn/api-client";
import { toId } from "@corelearn/contracts";

/**
 * Reporting playback position back to the server.
 *
 * Two rules, both about not hammering the API: position is sent at most once
 * every few seconds while playing, and the last position is flushed when the
 * unit unmounts — otherwise closing the tab mid-lesson loses up to an interval
 * of progress and the learner resumes further back than they got to.
 */

const REPORT_EVERY_MS = 5_000;

export function useUnitProgressReporter({
  courseSlug,
  enrollmentId,
  unitId,
}: {
  courseSlug: string;
  enrollmentId: string;
  unitId: string;
}) {
  const record = useRecordProgress(courseSlug);
  const lastSentAt = useRef(0);
  const pending = useRef<number | null>(null);

  const { mutate } = record;

  const flush = useCallback(() => {
    const positionSeconds = pending.current;
    if (positionSeconds === null) return;
    pending.current = null;
    lastSentAt.current = Date.now();
    mutate({ enrollmentId: toId(enrollmentId), unitId: toId(unitId), positionSeconds });
  }, [enrollmentId, mutate, unitId]);

  const reportPosition = useCallback(
    (positionSeconds: number) => {
      pending.current = positionSeconds;
      if (Date.now() - lastSentAt.current < REPORT_EVERY_MS) return;
      flush();
    },
    [flush],
  );

  // Flush on unmount so navigating away keeps the resume point accurate.
  useEffect(() => flush, [flush]);

  return { reportPosition, flush };
}
