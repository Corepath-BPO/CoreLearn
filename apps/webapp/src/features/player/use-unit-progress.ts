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
 *
 * Each report carries how much of the block has been watched without
 * skipping as well as where the playhead is: the server credits the first,
 * no faster than real time allows, and that is what finishing a must-watch
 * block is checked against. DECISIONS 268.
 */

const REPORT_EVERY_MS = 5_000;

type Report = { seconds: number; blockId: string | null; watched: number | null };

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
  const pending = useRef<Report | null>(null);
  const inFlight = useRef<Promise<unknown> | null>(null);

  const { mutateAsync } = record;

  /*
   * One report at a time, each after the last. Two writes for the same lesson
   * at once both read the credit as it was before either. The one saved last
   * wins, and if that is the older report, the time watched since is lost.
   * Finishing then fails on a video that was watched to the end. DECISIONS 271.
   */
  const send = useCallback(
    (report: Report): Promise<unknown> => {
      lastSentAt.current = Date.now();
      const previous = inFlight.current ?? Promise.resolve();
      const request = previous
        .then(() =>
          mutateAsync({
            enrollmentId: toId(enrollmentId),
            unitId: toId(unitId),
            positionSeconds: report.seconds,
            ...(report.blockId === null ? {} : { blockId: toId(report.blockId) }),
            ...(report.watched === null ? {} : { watchedSeconds: report.watched }),
          }),
        )
        .catch(() => {
          // A lost report is made up by the next one; the player carries on.
        });
      inFlight.current = request;
      return request;
    },
    [enrollmentId, mutateAsync, unitId],
  );

  const flush = useCallback(() => {
    const report = pending.current;
    if (report === null) return;
    pending.current = null;
    void send(report);
  }, [send]);

  /**
   * Sends what has not been sent yet and waits for it, and for anything
   * already on its way. Finishing a lesson waits on this, so the server has
   * the last of what was watched before it is asked whether that was enough.
   */
  const settle = useCallback(async () => {
    const report = pending.current;
    pending.current = null;
    if (report !== null) await send(report);
    else if (inFlight.current) await inFlight.current;
  }, [send]);

  /**
   * A lesson page can hold more than one video or audio block, each keeping
   * its own place. Moving to another block sends the last one's position
   * first, so it is not lost to the throttle.
   */
  const reportPosition = useCallback(
    (
      positionSeconds: number,
      blockId: string | null = null,
      watched: number | null = null,
    ) => {
      if (pending.current !== null && pending.current.blockId !== blockId) flush();
      pending.current = { seconds: positionSeconds, blockId, watched };
      if (Date.now() - lastSentAt.current < REPORT_EVERY_MS) return;
      flush();
    },
    [flush],
  );

  // Flush on unmount so navigating away keeps the resume point accurate.
  useEffect(() => flush, [flush]);

  return { reportPosition, flush, settle };
}
