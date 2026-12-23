/**
 * What the builder's video preview may do with the length it reads.
 *
 * The preview fills in the length of a video the author has just added or
 * replaced, once, so they do not have to type it. A video that was already
 * there when the lesson was opened keeps the length it was saved with: the
 * player reads a length every time it loads, and writing it back made a lesson
 * that had just been saved, or only opened, ask "Save your changes first?"
 * about a change nobody made — a second's difference, or a length typed by
 * hand, was enough. DECISIONS 282.
 *
 * `settledUrl` is the video whose length is no longer the preview's to fill:
 * the one the lesson opened with, then each new one once it has been read.
 * Returns the length to store, or null to leave the block as it is.
 */
export function lengthFromPreview(
  readSeconds: number,
  block: { playbackUrl: string; durationSeconds: number },
  settledUrl: string | null,
): number | null {
  if (!Number.isFinite(readSeconds) || readSeconds <= 0) return null;
  if (block.playbackUrl === settledUrl) return null;
  const whole = Math.max(1, Math.round(readSeconds));
  return whole === block.durationSeconds ? null : whole;
}
