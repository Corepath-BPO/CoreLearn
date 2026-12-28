import {
  TEXT_PLACEHOLDER_HTML,
  newBlock,
  type ContinueBlock,
  type PageBlock,
  type PageBlockKind,
  type PageContent,
} from "@corelearn/contracts";

import type { PartKind } from "@/features/player/lesson-parts";
import { plainTermsOf, shapesOf } from "@/features/player/text-shapes";

/**
 * A lesson's parts, as the builder edits them. DECISIONS 276.
 *
 * Nothing about parts is stored: a page is still one list of blocks. Parts
 * are how the author builds it — one thing at a time, in order — and every
 * change to them is written back as blocks:
 *
 * - a video, recording, PDF or embed is a part of its own;
 * - anything else belongs to the reading part it was written in;
 * - a Continue block is never seen as a block. It is the part after it
 *   "starting a new screen".
 *
 * Parts are not screens. Learners read a lesson as one page, every part under
 * the one before, and get a new screen only at a Continue (`partsOf`,
 * DECISIONS 280). Two reading parts in a row are only two parts because a
 * Continue is between them — "Split here" makes one, joining removes it — so
 * the second always starts a screen. Any other part starts one when the
 * author says so.
 *
 * Blocks keep their ids through every change, because a learner's watch
 * credit is kept against the video's id.
 */
export type EditorPart = {
  kind: PartKind;
  /** What is on the screen, in order. Never a Continue block. */
  blocks: PageBlock[];
  /**
   * The Continue block before this part, when there is one: the part starts a
   * new screen. Kept so that writing the parts back out does not mint a new
   * one each time.
   */
  opener: ContinueBlock | null;
};

const OWN_PART: Partial<Record<PageBlockKind, PartKind>> = {
  VIDEO: "video",
  AUDIO: "audio",
  PDF: "pdf",
  EMBED: "embed",
};

/** The block a part of each kind starts with. */
const FIRST_BLOCK: Record<PartKind, PageBlockKind> = {
  reading: "TEXT",
  video: "VIDEO",
  audio: "AUDIO",
  pdf: "PDF",
  embed: "EMBED",
};

/** The blocks a reading part can hold: everything but the parts of their own and Continue. */
export const READING_BLOCK_KINDS: readonly PageBlockKind[] = [
  "TEXT",
  "LIST",
  "IMAGE",
  "QUESTION",
  "FLASHCARDS",
  "TABS",
  "PROCESS",
  "LABELLED_GRAPHIC",
  "CHART",
  "DIVIDER",
];

/**
 * A page's parts: each video, recording, PDF and embed, and each run of
 * anything else. Each part remembers the Continue block before it.
 */
export function editorPartsOf(blocks: readonly PageBlock[]): EditorPart[] {
  const parts: EditorPart[] = [];
  let reading: PageBlock[] = [];
  let opener: ContinueBlock | null = null;

  const closeReading = () => {
    if (reading.length === 0) return;
    parts.push({ kind: "reading", blocks: reading, opener });
    reading = [];
    opener = null;
  };

  for (const block of blocks) {
    if (block.kind === "CONTINUE") {
      closeReading();
      opener = block;
      continue;
    }
    const own = OWN_PART[block.kind];
    if (own) {
      closeReading();
      parts.push({ kind: own, blocks: [block], opener });
      opener = null;
      continue;
    }
    reading.push(block);
  }
  closeReading();

  return parts;
}

/**
 * Whether a part starts a new screen for learners. The first never does: it
 * is on the lesson's first screen. A reading part after a reading part always
 * does, or they would be one part.
 */
export function startsScreen(parts: readonly EditorPart[], index: number): boolean {
  const part = parts[index];
  const before = parts.slice(0, index).findLast((other) => other.blocks.length > 0);
  if (!part || !before) return false;
  return part.opener !== null || (part.kind === "reading" && before.kind === "reading");
}

/** A part made to start a new screen, or to carry on the one before. */
export function withScreenStart(
  parts: readonly EditorPart[],
  index: number,
  starts: boolean,
  makeId: () => string,
): EditorPart[] {
  return parts.map((part, at) => {
    if (at !== index) return part;
    if (!starts) return { ...part, opener: null };
    if (part.opener) return part;
    const opener = newBlock("CONTINUE", makeId());
    return opener.kind === "CONTINUE" ? { ...part, opener } : part;
  });
}

/**
 * The parts written back as one list of blocks: a Continue before each part
 * that starts a new screen, and nowhere else.
 */
export function blocksOfParts(
  parts: readonly EditorPart[],
  makeId: () => string,
): PageBlock[] {
  const blocks: PageBlock[] = [];
  parts.forEach((part, index) => {
    if (part.blocks.length === 0) return;
    if (startsScreen(parts, index)) {
      blocks.push(part.opener ?? newBlock("CONTINUE", makeId()));
    }
    blocks.push(...part.blocks);
  });
  return blocks;
}

/** A new part of a kind, with the block it starts with. */
export function newPart(kind: PartKind, makeId: () => string): EditorPart {
  return { kind, blocks: [newBlock(FIRST_BLOCK[kind], makeId())], opener: null };
}

/** A part added at a position; 0 puts it first. */
export function insertPart(
  parts: readonly EditorPart[],
  at: number,
  part: EditorPart,
): EditorPart[] {
  return [...parts.slice(0, at), part, ...parts.slice(at)];
}

export function removePart(parts: readonly EditorPart[], index: number): EditorPart[] {
  return parts.filter((_part, at) => at !== index);
}

/** One place up (-1) or down (1). Out of range is no change. */
export function movePart(
  parts: readonly EditorPart[],
  index: number,
  delta: -1 | 1,
): EditorPart[] {
  const target = index + delta;
  if (target < 0 || target >= parts.length) return [...parts];
  const next = [...parts];
  const [moved] = next.splice(index, 1);
  if (moved) next.splice(target, 0, moved);
  return next;
}

/**
 * "Split here": the blocks of a reading part from `at` on become a part of
 * their own, straight after it. Splitting at the first block, or past the
 * last, would leave an empty part, so it is no change.
 */
export function splitPart(
  parts: readonly EditorPart[],
  index: number,
  at: number,
): EditorPart[] {
  const part = parts[index];
  if (part?.kind !== "reading" || at <= 0 || at >= part.blocks.length) return [...parts];
  return [
    ...parts.slice(0, index),
    { ...part, blocks: part.blocks.slice(0, at) },
    { kind: "reading", blocks: part.blocks.slice(at), opener: null },
    ...parts.slice(index + 1),
  ];
}

/** Undoes a split: a reading part's blocks go on the end of the reading part before it. */
export function joinWithPrevious(
  parts: readonly EditorPart[],
  index: number,
): EditorPart[] {
  const part = parts[index];
  const before = parts[index - 1];
  if (part?.kind !== "reading" || before?.kind !== "reading") return [...parts];
  return [
    ...parts.slice(0, index - 1),
    { ...before, blocks: [...before.blocks, ...part.blocks] },
    ...parts.slice(index + 1),
  ];
}

/** A part with its blocks replaced. Its kind and opener stay. */
export function withBlocks(
  parts: readonly EditorPart[],
  index: number,
  blocks: PageBlock[],
): EditorPart[] {
  return parts.map((part, at) => (at === index ? { ...part, blocks } : part));
}

/**
 * A lesson nobody has started: the one text block every new lesson is made
 * with, still saying "Write this lesson." The builder asks what it starts with
 * instead of showing that block. DECISIONS 276.
 */
export function isUnstartedPage(content: PageContent): boolean {
  const [only] = content.blocks;
  return (
    content.blocks.length === 1 &&
    only?.kind === "TEXT" &&
    only.html === TEXT_PLACEHOLDER_HTML
  );
}

/**
 * The stand-in text once an author has chosen it: the same sentence and an
 * empty paragraph. DECISIONS 306.
 *
 * It is the stand-in in every way but one. The sentence is still there, so
 * the publish check still asks for it to be written, which it would not do
 * for a block left empty; and it is no longer what a lesson is made with, so
 * the lesson does not count as unstarted.
 */
const CHOSEN_TEXT_HTML = `${TEXT_PLACEHOLDER_HTML}<p></p>`;

/** Whether a text block has nothing of the author's in it yet. */
export function isStandInText(html: string): boolean {
  return html === TEXT_PLACEHOLDER_HTML || html === CHOSEN_TEXT_HTML;
}

/**
 * The page to save for a lesson its author has started. The same page, unless
 * all that is on it is an unwritten text block: saved as that, it would ask
 * how to start again the next time it was opened.
 */
export function startedPage(content: PageContent): PageContent {
  if (!isUnstartedPage(content)) return content;
  return {
    ...content,
    blocks: content.blocks.map((block) =>
      block.kind === "TEXT" ? { ...block, html: CHOSEN_TEXT_HTML } : block,
    ),
  };
}

/**
 * How learners will see a block, when it is not as written: a list of terms
 * as term cards, numbered steps as step cards. Null when it is shown as it
 * is. The same reading the player does (DECISIONS 274), so the author is not
 * surprised by it.
 */
export function shownAsHint(block: PageBlock): string | null {
  const cards = (count: number, what: string) =>
    `Learners see ${count === 1 ? "this" : "these"} as ${String(count)} ${what} card${
      count === 1 ? "" : "s"
    }.`;

  if (block.kind === "LIST") {
    if (block.style === "NUMBERED" && block.items.length > 1) {
      return cards(block.items.length, "step");
    }
    const terms = block.style === "BULLETED" ? plainTermsOf(block.items) : null;
    return terms ? cards(terms.length, "term") : null;
  }

  if (block.kind === "TEXT" && block.style === "PLAIN") {
    const shapes = shapesOf(block.html);
    const terms = shapes
      .filter((shape) => shape.kind === "terms")
      .reduce((sum, shape) => sum + shape.items.length, 0);
    const steps = shapes
      .filter((shape) => shape.kind === "steps")
      .reduce((sum, shape) => sum + shape.items.length, 0);
    if (terms > 0 && steps === 0) return cards(terms, "term");
    if (steps > 0 && terms === 0) return cards(steps, "step");
    if (terms > 0 && steps > 0) {
      return `Learners see the lists here as ${String(terms)} term and ${String(steps)} step cards.`;
    }
  }

  return null;
}
