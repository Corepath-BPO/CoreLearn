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
  const pending = useRef<{ seconds: number; blockId: string | null } | null>(null);

  const { mutate } = record;

  const flush = useCallback(() => {
    const position = pending.current;
    if (position === null) return;
    pending.current = null;
    lastSentAt.current = Date.now();
    mutate({
      enrollmentId: toId(enrollmentId),
      unitId: toId(unitId),
      positionSeconds: position.seconds,
      ...(position.blockId === null ? {} : { blockId: toId(position.blockId) }),
    });
  }, [enrollmentId, mutate, unitId]);

  /**
   * A lesson page can hold more than one video or audio block, each keeping
   * its own place. Moving to another block sends the last one's position
   * first, so it is not lost to the throttle.
   */
  const reportPosition = useCallback(
    (positionSeconds: number, blockId: string | null = null) => {
      if (pending.current !== null && pending.current.blockId !== blockId) flush();
      pending.current = { seconds: positionSeconds, blockId };
      if (Date.now() - lastSentAt.current < REPORT_EVERY_MS) return;
      flush();
    },
    [flush],
  );

  // Flush on unmount so navigating away keeps the resume point accurate.
  useEffect(() => flush, [flush]);

  return { reportPosition, flush };
}
