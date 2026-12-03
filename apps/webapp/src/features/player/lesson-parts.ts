import {
  isMustWatch,
  type AudioBlock,
  type PageBlock,
  type VideoBlock,
} from "@corelearn/contracts";

import { plainText } from "./text-shapes";

/**
 * A lesson, one screen per part. DECISIONS 273.
 *
 * Every video, recording, PDF and embed is a part of its own, so each gets
 * the whole screen; a Continue block also starts a new part, for authors who
 * want a long read split up. Everything else — text, lists, images, practice
 * questions and the rest — stays together with what it was written beside.
 */
export type PartKind = "reading" | "video" | "audio" | "pdf" | "embed";

export type LessonPart = {
  kind: PartKind;
  blocks: PageBlock[];
};

const OWN_PART: Partial<Record<PageBlock["kind"], PartKind>> = {
  VIDEO: "video",
  AUDIO: "audio",
  PDF: "pdf",
  EMBED: "embed",
};

export function partsOf(blocks: readonly PageBlock[]): LessonPart[] {
  const parts: LessonPart[] = [];
  let reading: PageBlock[] = [];

  const closeReading = () => {
    // A divider on its own, left between two videos, is not a screen.
    if (reading.some((block) => block.kind !== "DIVIDER")) {
      parts.push({ kind: "reading", blocks: reading });
    }
    reading = [];
  };

  for (const block of blocks) {
    if (block.kind === "CONTINUE") {
      closeReading();
      continue;
    }
    const own = OWN_PART[block.kind];
    if (own) {
      closeReading();
      parts.push({ kind: own, blocks: [block] });
      continue;
    }
    reading.push(block);
  }
  closeReading();

  // A page always has a screen, even one with nothing on it yet.
  return parts.length > 0 ? parts : [{ kind: "reading", blocks: [] }];
}

/** The videos and recordings in a part that have to be played before going on. */
export function gatesOf(part: LessonPart | undefined): (VideoBlock | AudioBlock)[] {
  if (!part) return [];
  return part.blocks.filter(
    (block): block is VideoBlock | AudioBlock =>
      (block.kind === "VIDEO" || block.kind === "AUDIO") && isMustWatch(block),
  );
}

/** The part a block is in, or -1. */
export function partWith(parts: readonly LessonPart[], blockId: string): number {
  return parts.findIndex((part) => part.blocks.some((block) => block.id === blockId));
}

/** What a part is, as its chip says it. */
export const PART_LABEL: Record<PartKind, string> = {
  reading: "Reading",
  video: "Video",
  audio: "Recording",
  pdf: "Document",
  embed: "Interactive",
};

/**
 * A part's name, for the card that points to it from the part before: the
 * first heading of a reading part, or what kind of thing it is.
 */
export function partTitle(part: LessonPart): string {
  if (part.kind !== "reading") {
    return {
      video: "The video",
      audio: "The recording",
      pdf: "The document",
      embed: "An interactive page",
    }[part.kind];
  }
  for (const block of part.blocks) {
    const html = block.kind === "TEXT" ? block.html : null;
    const heading = html?.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i)?.[1];
    if (heading) {
      const text = plainText(heading);
      if (text) return text;
    }
  }
  return "More to read";
}
