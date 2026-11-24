/**
 * Where each chapter of the story holds still, in page coordinates.
 *
 * A chapter's formation is complete while the middle of the window is inside
 * `[start, end]`: for a chapter one screen tall that is a single point, its
 * middle; for a pinned chapter it is the whole time it is pinned. Between one
 * chapter's `end` and the next one's `start`, the scene morphs.
 */
export type StageHold = readonly [start: number, end: number];

/** Measures every `[data-stage]` element under `root`, in document order. */
export function measureStages(root: HTMLElement): StageHold[] {
  const viewport = window.innerHeight;
  return Array.from(root.querySelectorAll<HTMLElement>("[data-stage]"), (element) => {
    const top = element.getBoundingClientRect().top + window.scrollY;
    const height = element.offsetHeight;
    const half = Math.min(height, viewport) / 2;
    return [top + half, top + height - half] as const;
  });
}

/**
 * The story's position as a continuous number: 2 is "chapter 2, formed",
 * 2.5 is "halfway from chapter 2 to chapter 3".
 *
 * `probe` is the page coordinate of the middle of the window.
 */
export function stageAt(probe: number, holds: readonly StageHold[]): number {
  for (let index = 0; index < holds.length; index++) {
    const hold = holds[index];
    if (!hold) break;
    const [start, end] = hold;
    if (probe < start) {
      const previous = holds[index - 1];
      if (!previous) return 0;
      const gap = start - previous[1];
      return gap <= 0 ? index : index - 1 + (probe - previous[1]) / gap;
    }
    if (probe <= end) return index;
  }
  return Math.max(0, holds.length - 1);
}
