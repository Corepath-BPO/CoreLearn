import { newBlock, type PageBlock, type PageBlockKind } from "@corelearn/contracts";

/**
 * Layouts a new lesson can start from. DECISIONS 304.
 *
 * A template is a list of blocks and nothing else: picking one fills the
 * lesson's draft, and from there it is an ordinary page, saved the ordinary
 * way. So the API never hears the word, nothing is stored about which one a
 * lesson came from, and this list lives with the builder rather than in the
 * contracts, where a course's templates are because the API builds from them
 * (DECISIONS 302).
 *
 * Each is made of the blocks Add makes (`newBlock`), still holding the words
 * and files they are added with, so the publish checklist asks for every one
 * to be filled in and a template can never be published as it came. The
 * headings between them are the exception: "Key points" is something a lesson
 * might well keep.
 */

/** One block of a template: its kind, and anything that differs from a new one. */
type Step =
  | { kind: Exclude<PageBlockKind, "CONTINUE"> }
  | { kind: "TEXT"; style: "NOTE" | "TIP" }
  | { kind: "LIST"; style: "CHECKLIST" | "NUMBERED" }
  | { kind: "TABS"; layout: "ACCORDION" }
  | { kind: "FLASHCARDS"; layout: "STACK" }
  | { heading: string };

export type LessonTemplate = {
  id: string;
  name: string;
  /** What it is for, in a line. */
  line: string;
  steps: readonly Step[];
};

export const LESSON_TEMPLATES: readonly LessonTemplate[] = [
  {
    id: "explainer",
    name: "Explain one idea",
    line: "An introduction, a picture, the points to remember and a question to check them.",
    steps: [
      { kind: "TEXT" },
      { kind: "IMAGE" },
      { heading: "Key points" },
      { kind: "LIST" },
      { kind: "TEXT", style: "NOTE" },
      { heading: "Check yourself" },
      { kind: "QUESTION" },
    ],
  },
  {
    id: "video-lesson",
    name: "Video with a check",
    line: "A few words first, the video, what to take from it and a question.",
    steps: [
      { kind: "TEXT" },
      { kind: "VIDEO" },
      { heading: "What to take from it" },
      { kind: "LIST" },
      { heading: "Check yourself" },
      { kind: "QUESTION" },
    ],
  },
  {
    id: "how-to",
    name: "Step-by-step guide",
    line: "How to do a task: the steps one at a time, a tip, and a checklist to finish on.",
    steps: [
      { kind: "TEXT" },
      { kind: "PROCESS" },
      { kind: "TEXT", style: "TIP" },
      { heading: "Before you finish" },
      { kind: "LIST", style: "CHECKLIST" },
      { heading: "Check yourself" },
      { kind: "QUESTION" },
    ],
  },
  {
    id: "policy",
    name: "Policy or reference",
    line: "Something to read and keep: sections that open one at a time, the document itself and a question.",
    steps: [
      { kind: "TEXT" },
      { kind: "TABS", layout: "ACCORDION" },
      { heading: "The full document" },
      { kind: "PDF" },
      { kind: "TEXT", style: "NOTE" },
      { heading: "Check yourself" },
      { kind: "QUESTION" },
    ],
  },
  {
    id: "terms",
    name: "Words to learn",
    line: "Terms and what they mean, as cards to turn over, then a question.",
    steps: [
      { kind: "TEXT" },
      { kind: "FLASHCARDS", layout: "STACK" },
      { heading: "Check yourself" },
      { kind: "QUESTION" },
    ],
  },
  {
    id: "tour",
    name: "Tour of a product or place",
    line: "A picture with numbered markers, the details under tabs, and a question.",
    steps: [
      { kind: "TEXT" },
      { kind: "LABELLED_GRAPHIC" },
      { kind: "TABS" },
      { heading: "Check yourself" },
      { kind: "QUESTION" },
    ],
  },
];

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function blockOf(step: Step, id: string): PageBlock {
  if ("heading" in step) {
    const block = newBlock("TEXT", id);
    return block.kind === "TEXT"
      ? { ...block, html: `<h2>${escapeHtml(step.heading)}</h2>` }
      : block;
  }
  const block = newBlock(step.kind, id);
  if (block.kind === "TEXT" && "style" in step && step.kind === "TEXT") {
    return { ...block, style: step.style };
  }
  if (block.kind === "LIST" && "style" in step && step.kind === "LIST") {
    return { ...block, style: step.style };
  }
  if (block.kind === "TABS" && "layout" in step && step.kind === "TABS") {
    return { ...block, layout: step.layout };
  }
  if (block.kind === "FLASHCARDS" && "layout" in step && step.kind === "FLASHCARDS") {
    return { ...block, layout: step.layout };
  }
  return block;
}

/** A template's blocks, each with an id of its own. */
export function blocksOfTemplate(
  template: LessonTemplate,
  makeId: () => string,
): PageBlock[] {
  return template.steps.map((step) => blockOf(step, makeId()));
}

/**
 * The kinds of block a template has, once each, in the order they first
 * appear: what its card shows. A heading is text.
 */
export function kindsOfTemplate(template: LessonTemplate): PageBlockKind[] {
  const kinds: PageBlockKind[] = [];
  for (const step of template.steps) {
    const kind = "heading" in step ? "TEXT" : step.kind;
    if (!kinds.includes(kind)) kinds.push(kind);
  }
  return kinds;
}
