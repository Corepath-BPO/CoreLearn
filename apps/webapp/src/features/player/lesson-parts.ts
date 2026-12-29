import {
  isMustWatch,
  type AudioBlock,
  type PageBlock,
  type VideoBlock,
} from "@corelearn/contracts";

import { plainText } from "./text-shapes";

/**
 * A lesson's screens. DECISIONS 273, changed by 280.
 *
 * A lesson is one page, read from top to bottom, with its videos, recordings,
 * PDFs and embeds where the author put them among the text. It becomes more
 * than one screen only where the author says so, with a Continue block.
 *
 * A part's kind is what the screen is given over to. A part that is nothing
 * but one video, recording, PDF or embed is that kind, and gets the screen to
 * itself; anything else is a reading part, whatever it has in it.
 */
export type PartKind = "reading" | "video" | "audio" | "pdf" | "embed";

export type LessonPart = {
  kind: PartKind;
  blocks: PageBlock[];
};

const ALONE: Partial<Record<PageBlock["kind"], PartKind>> = {
  VIDEO: "video",
  AUDIO: "audio",
  PDF: "pdf",
  EMBED: "embed",
};

/** What a run of blocks is, as a screen. */
function kindOf(blocks: readonly PageBlock[]): PartKind {
  const [only, ...rest] = blocks.filter((block) => block.kind !== "DIVIDER");
  return (only && rest.length === 0 ? ALONE[only.kind] : undefined) ?? "reading";
}

export function partsOf(blocks: readonly PageBlock[]): LessonPart[] {
  const parts: LessonPart[] = [];
  let run: PageBlock[] = [];

  const close = () => {
    // A divider on its own, left between two Continues, is not a screen.
    if (run.some((block) => block.kind !== "DIVIDER")) {
      const kind = kindOf(run);
      // A screen given over to one thing shows that thing and no rules.
      parts.push({
        kind,
        blocks:
          kind === "reading" ? run : run.filter((block) => block.kind !== "DIVIDER"),
      });
    }
    run = [];
  };

  for (const block of blocks) {
    if (block.kind === "CONTINUE") close();
    else run.push(block);
  }
  close();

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

/**
 * The video that has the screen when this part is opened in full screen: the
 * one whose button was pressed, or else the video the part is. Null is a part
 * that leaves full screen. DECISIONS 326.
 */
export function stagedVideoIn(
  part: LessonPart | undefined,
  pressedBlockId: string | null,
): VideoBlock | null {
  const videos = part?.blocks.filter((block) => block.kind === "VIDEO") ?? [];
  return (
    videos.find((block) => block.id === pressedBlockId) ??
    (part?.kind === "video" ? videos[0] : undefined) ??
    null
  );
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
