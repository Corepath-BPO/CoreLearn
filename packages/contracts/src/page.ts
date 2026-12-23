import { z } from "zod";

import {
  FillBlankQuestionSchema,
  MatchingQuestionSchema,
  MultipleChoiceQuestionSchema,
  OrderingQuestionSchema,
  SingleChoiceQuestionSchema,
  TrueFalseQuestionSchema,
} from "./assessment";
import type { UnitType } from "./enums";
import { AssetPathSchema, IdSchema, UrlSchema, type Id } from "./primitives";

/**
 * A lesson page: an ordered list of blocks (decision 213).
 *
 * Every lesson that is not a quiz or an assignment is a page. A page of one
 * video block is what a video lesson used to be; a page can also put the
 * reading, the video, a diagram and a practice question in one place.
 *
 * Block is a discriminated union on `kind`, for the same reason Question is
 * one on `type`: each block carries exactly the fields it can be rendered
 * from, and the editor and the player both get exhaustiveness for free — a
 * new block cannot be added without both learning to show it.
 *
 * Every block has an id, stable across saves, so the player can remember
 * where a learner got to (the last Continue they pressed, a video's position)
 * and the editor can keep a block's state while the list around it changes.
 */

const blockBase = { id: IdSchema };

/** Rich text. The HTML is sanitised on the server, like a Reading lesson's was. */
/**
 * The colours an author can give a run of text: `<span data-tone="red">`.
 *
 * Names, not values. A lesson says "red" and the theme decides which red, so
 * the same lesson reads on a light page and a dark one, and no lesson can set
 * a colour the interface did not choose (DECISIONS 279).
 */
export const TEXT_TONES = ["red", "amber", "green", "blue"] as const;
export type TextTone = (typeof TEXT_TONES)[number];

export const TextBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("TEXT"),
  /**
   * How it is set: plain, two columns, or set off from the text around it as
   * a note (something to know), a tip (something to do) or a quote.
   */
  style: z.enum(["PLAIN", "TWO_COLUMN", "NOTE", "TIP", "QUOTE"]),
  html: z.string().min(1),
});

export const ListBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("LIST"),
  style: z.enum(["BULLETED", "NUMBERED", "CHECKLIST"]),
  items: z.array(z.string().min(1)).min(1),
});

export const PageImageSchema = z.object({
  url: AssetPathSchema,
  /** Required: an image a screen reader cannot describe is not in the lesson. */
  alt: z.string().min(1),
  caption: z.string().nullable(),
});

export const ImageBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("IMAGE"),
  /**
   * One image, centred or full width; one beside text, either side, or under
   * it; or several as a carousel or a grid.
   */
  layout: z.enum([
    "CENTERED",
    "FULL_WIDTH",
    "BESIDE_TEXT_LEFT",
    "BESIDE_TEXT_RIGHT",
    "TEXT_ON_IMAGE",
    "CAROUSEL",
    "GRID",
  ]),
  images: z.array(PageImageSchema).min(1),
  /** The text for the layouts that have some; null for the rest. */
  html: z.string().nullable(),
});

export const VideoBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("VIDEO"),
  /** An uploaded file, a file or HLS manifest elsewhere, or YouTube or Vimeo. */
  playbackUrl: AssetPathSchema,
  durationSeconds: z.number().int().positive(),
  /** WebVTT, uploaded or linked. YouTube and Vimeo bring their own. */
  captionsUrl: AssetPathSchema.nullable(),
  transcript: z
    .array(z.object({ startSeconds: z.number().nonnegative(), text: z.string().min(1) }))
    .nullable(),
  /**
   * How much of it a learner has to watch before the page counts as done,
   * or null if watching is up to them. A video lesson's "watch 90%" rule
   * moved here when lessons became pages.
   */
  requiredPercent: z.number().int().min(1).max(100).nullable(),
});

export const AudioBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("AUDIO"),
  fileUrl: AssetPathSchema,
  durationSeconds: z.number().int().positive(),
  transcript: z.string().nullable(),
  /** As a video's: how much has to be listened to, or null for none. */
  requiredPercent: z.number().int().min(1).max(100).nullable(),
});

export const PdfBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("PDF"),
  fileUrl: AssetPathSchema,
  pageCount: z.number().int().positive(),
  downloadable: z.boolean(),
});

export const EmbedBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("EMBED"),
  embedUrl: UrlSchema,
  /** Rendered in a sandboxed iframe at this aspect ratio. */
  aspectRatio: z.enum(["16/9", "4/3", "1/1"]),
});

export const DividerBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("DIVIDER"),
  /** A line, or a line with the part's number on it. */
  style: z.enum(["LINE", "NUMBERED"]),
});

/**
 * "Continue": everything after it stays out of sight until the learner
 * presses it, so a long page arrives a part at a time.
 */
export const ContinueBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("CONTINUE"),
  label: z.string().min(1),
});

/**
 * A practice question: answered on the page, marked in the browser, and not
 * recorded anywhere. Its answer travels with the page for that reason — a
 * question whose answer must not be readable belongs in a Quiz lesson.
 * Written answers are left out, because there is nobody to mark them.
 */
export const PracticeQuestionSchema = z.discriminatedUnion("type", [
  SingleChoiceQuestionSchema,
  MultipleChoiceQuestionSchema,
  TrueFalseQuestionSchema,
  FillBlankQuestionSchema,
  MatchingQuestionSchema,
  OrderingQuestionSchema,
]);
export type PracticeQuestion = z.infer<typeof PracticeQuestionSchema>;

export const QuestionBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("QUESTION"),
  question: PracticeQuestionSchema,
  image: PageImageSchema.nullable(),
});

/*
 * The interactive blocks (decision 214): things a learner does something
 * with on the page — turns, opens, steps through, points at — rather than
 * reads or plays. None of them is recorded.
 */

/** One side of a flashcard: words, and a picture if it helps. */
export const CardSideSchema = z.object({
  text: z.string().min(1),
  image: PageImageSchema.nullable(),
});

/** Cards turned over by the learner, laid out together or one at a time. */
export const FlashcardsBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("FLASHCARDS"),
  layout: z.enum(["GRID", "STACK"]),
  cards: z
    .array(z.object({ id: IdSchema, front: CardSideSchema, back: CardSideSchema }))
    .min(1),
});

/** Parts a learner opens one at a time, as tabs or as an accordion. */
export const TabsBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("TABS"),
  layout: z.enum(["TABS", "ACCORDION"]),
  items: z
    .array(
      z.object({
        id: IdSchema,
        title: z.string().min(1),
        /** Rich text, sanitised on the server like a text block's. */
        html: z.string().min(1),
        image: PageImageSchema.nullable(),
      }),
    )
    .min(1),
});

/** An introduction, then steps walked through in order with Next and Back. */
export const ProcessBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("PROCESS"),
  intro: z.object({ title: z.string().min(1), html: z.string().min(1) }),
  steps: z
    .array(
      z.object({
        id: IdSchema,
        title: z.string().min(1),
        html: z.string().min(1),
        image: PageImageSchema.nullable(),
      }),
    )
    .min(1),
});

/**
 * A picture with numbered markers on it, each opening a label. A marker's
 * place is a percentage of the picture's width and height, so it stays put
 * on any screen.
 */
export const LabelledGraphicBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("LABELLED_GRAPHIC"),
  image: PageImageSchema,
  markers: z
    .array(
      z.object({
        id: IdSchema,
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        title: z.string().min(1),
        text: z.string(),
      }),
    )
    .min(1),
});

/** A small chart from a table of labels and numbers, drawn in the theme's colours. */
export const ChartBlockSchema = z.object({
  ...blockBase,
  kind: z.literal("CHART"),
  chart: z.enum(["BAR", "LINE", "PIE", "DONUT", "HALF_DONUT"]),
  title: z.string(),
  rows: z
    .array(z.object({ label: z.string().min(1), value: z.number().finite() }))
    .min(1),
});

export const PageBlockSchema = z.discriminatedUnion("kind", [
  TextBlockSchema,
  ListBlockSchema,
  ImageBlockSchema,
  VideoBlockSchema,
  AudioBlockSchema,
  PdfBlockSchema,
  EmbedBlockSchema,
  DividerBlockSchema,
  ContinueBlockSchema,
  QuestionBlockSchema,
  FlashcardsBlockSchema,
  TabsBlockSchema,
  ProcessBlockSchema,
  LabelledGraphicBlockSchema,
  ChartBlockSchema,
]);
export type PageBlock = z.infer<typeof PageBlockSchema>;
export type PageBlockKind = PageBlock["kind"];

export type TextBlock = z.infer<typeof TextBlockSchema>;
export type ListBlock = z.infer<typeof ListBlockSchema>;
export type ImageBlock = z.infer<typeof ImageBlockSchema>;
export type VideoBlock = z.infer<typeof VideoBlockSchema>;
export type AudioBlock = z.infer<typeof AudioBlockSchema>;
export type PdfBlock = z.infer<typeof PdfBlockSchema>;
export type EmbedBlock = z.infer<typeof EmbedBlockSchema>;
export type DividerBlock = z.infer<typeof DividerBlockSchema>;
export type ContinueBlock = z.infer<typeof ContinueBlockSchema>;
export type QuestionBlock = z.infer<typeof QuestionBlockSchema>;
export type FlashcardsBlock = z.infer<typeof FlashcardsBlockSchema>;
export type TabsBlock = z.infer<typeof TabsBlockSchema>;
export type ProcessBlock = z.infer<typeof ProcessBlockSchema>;
export type LabelledGraphicBlock = z.infer<typeof LabelledGraphicBlockSchema>;
export type ChartBlock = z.infer<typeof ChartBlockSchema>;
export type PageImage = z.infer<typeof PageImageSchema>;

export const PageContentSchema = z.object({
  type: z.literal("PAGE"),
  blocks: z.array(PageBlockSchema).min(1),
});
export type PageContent = z.infer<typeof PageContentSchema>;

/**
 * The unit types a page can be. A page's type is not chosen but read off it
 * (`leadTypeOf`), so the outline can still say "Video · 8 min" for a page
 * that is mostly a video, and nothing keyed on the type had to change.
 */
export const PAGE_UNIT_TYPES = ["TEXT", "VIDEO", "PDF", "AUDIO", "EMBED"] as const;
export type PageUnitType = (typeof PAGE_UNIT_TYPES)[number];

export function isPageUnitType(type: UnitType): type is PageUnitType {
  return (PAGE_UNIT_TYPES as readonly string[]).includes(type);
}

/**
 * What a page reads as: its first video, audio, PDF or embed, or Reading
 * when it has none of those. Stored as the unit's type whenever the page is
 * saved.
 */
export function leadTypeOf(content: PageContent): PageUnitType {
  for (const block of content.blocks) {
    if (block.kind === "VIDEO") return "VIDEO";
    if (block.kind === "AUDIO") return "AUDIO";
    if (block.kind === "PDF") return "PDF";
    if (block.kind === "EMBED") return "EMBED";
  }
  return "TEXT";
}

/** The blocks that have to be played through before the page is done. */
export function timedBlocksOf(content: PageContent): (VideoBlock | AudioBlock)[] {
  return content.blocks.filter(
    (block): block is VideoBlock | AudioBlock =>
      (block.kind === "VIDEO" || block.kind === "AUDIO") &&
      block.requiredPercent !== null,
  );
}

/*
 * What a new lesson starts as. Recognisable stand-ins rather than empty
 * fields, because a block cannot be valid without them (decision 061): a
 * video block cannot exist without an address. The publish check treats a
 * page still holding one as unfinished.
 */
export const TEXT_PLACEHOLDER_HTML = "<p>Write this lesson.</p>";
/*
 * The bundled samples, marked with a fragment: they still load in the editor
 * and the player, but a lesson that really uses the sample file is not taken
 * for one nobody has filled in.
 */
export const PDF_PLACEHOLDER_URL = "/media/sample-guide.pdf#placeholder";
export const AUDIO_PLACEHOLDER_URL = "/media/sample-lesson.mp3#placeholder";
export const IMAGE_PLACEHOLDER_URL = "/media/sample-cover.svg#placeholder";
export const EMBED_PLACEHOLDER_URL = "https://example.com/replace-this";
/** What a new video block points at until somebody chooses its video. */
export const VIDEO_PLACEHOLDER_URL =
  "https://media.corelearn.test/placeholder/index.m3u8";

/** A block of each kind as it is first added, before the author fills it in. */
export function newBlock(kind: PageBlockKind, id: string): PageBlock {
  const blockId = IdSchema.parse(id);
  switch (kind) {
    case "TEXT":
      return { id: blockId, kind, style: "PLAIN", html: TEXT_PLACEHOLDER_HTML };
    case "LIST":
      return { id: blockId, kind, style: "BULLETED", items: ["First point"] };
    case "IMAGE":
      return {
        id: blockId,
        kind,
        layout: "CENTERED",
        images: [
          { url: IMAGE_PLACEHOLDER_URL, alt: "Describe this image", caption: null },
        ],
        html: null,
      };
    case "VIDEO":
      return {
        id: blockId,
        kind,
        playbackUrl: VIDEO_PLACEHOLDER_URL,
        durationSeconds: 300,
        captionsUrl: null,
        transcript: null,
        requiredPercent: 90,
      };
    case "AUDIO":
      return {
        id: blockId,
        kind,
        fileUrl: AUDIO_PLACEHOLDER_URL,
        durationSeconds: 180,
        transcript: null,
        requiredPercent: null,
      };
    case "PDF":
      return {
        id: blockId,
        kind,
        fileUrl: PDF_PLACEHOLDER_URL,
        pageCount: 1,
        downloadable: true,
      };
    case "EMBED":
      return { id: blockId, kind, embedUrl: EMBED_PLACEHOLDER_URL, aspectRatio: "16/9" };
    case "DIVIDER":
      return { id: blockId, kind, style: "LINE" };
    case "CONTINUE":
      return { id: blockId, kind, label: "Continue" };
    case "FLASHCARDS": {
      const card = (n: number, front: string, back: string) => ({
        id: IdSchema.parse(`${id}_c${String(n)}`),
        front: { text: front, image: null },
        back: { text: back, image: null },
      });
      return {
        id: blockId,
        kind,
        layout: "GRID",
        cards: [
          card(0, "A word to learn", "What it means"),
          card(1, "Another word", "What that one means"),
        ],
      };
    }
    case "TABS": {
      const item = (n: number, title: string) => ({
        id: IdSchema.parse(`${id}_t${String(n)}`),
        title,
        html: `<p>What goes under "${title}".</p>`,
        image: null,
      });
      return {
        id: blockId,
        kind,
        layout: "TABS",
        items: [item(0, "First"), item(1, "Second")],
      };
    }
    case "PROCESS": {
      const step = (n: number) => ({
        id: IdSchema.parse(`${id}_s${String(n)}`),
        title: `Step ${String(n + 1)}`,
        html: "<p>What happens at this step.</p>",
        image: null,
      });
      return {
        id: blockId,
        kind,
        intro: { title: "How it works", html: "<p>What the steps below add up to.</p>" },
        steps: [step(0), step(1), step(2)],
      };
    }
    case "LABELLED_GRAPHIC":
      return {
        id: blockId,
        kind,
        image: {
          url: IMAGE_PLACEHOLDER_URL,
          alt: "Describe this picture",
          caption: null,
        },
        markers: [
          {
            id: IdSchema.parse(`${id}_m0`),
            x: 30,
            y: 40,
            title: "This part",
            text: "What it is, and why it matters.",
          },
        ],
      };
    case "CHART":
      return {
        id: blockId,
        kind,
        chart: "BAR",
        title: "",
        rows: [
          { label: "First", value: 40 },
          { label: "Second", value: 25 },
          { label: "Third", value: 35 },
        ],
      };
    case "QUESTION": {
      const option = (n: number) => IdSchema.parse(`${id}_o${String(n)}`);
      return {
        id: blockId,
        kind,
        image: null,
        question: {
          id: IdSchema.parse(`${id}_q`),
          type: "SINGLE",
          prompt: "Ask something the page has just taught",
          explanation: null,
          points: 1,
          options: [
            { id: option(0), text: "The right answer" },
            { id: option(1), text: "A likely wrong one" },
          ],
          correctOptionId: option(0),
        },
      };
    }
  }
}

/** A new lesson of a type: a page that starts with a block of that kind. */
export function newPageFor(type: PageUnitType, blockId: string): PageContent {
  return { type: "PAGE", blocks: [newBlock(type, blockId)] };
}

/**
 * The words new blocks and quiz questions are added with, wherever they sit as
 * a whole field. DECISIONS 238.
 *
 * They read like placeholders but are real values, so an author who typed
 * after one, or never replaced it, published it: "Write this lesson. Bend your
 * knees…", a practice question asking "Ask something the page has just taught".
 * The builder shows a field still holding one as empty, with the words as its
 * placeholder, and the publish check treats it as unfinished.
 *
 * Only unmistakable ones. A matching pair's "Left" / "Right", or a fill-in
 * answer "answer", could be somebody's real content, so they are not here.
 */
export const STARTER_TEXTS: readonly string[] = [
  "Write this lesson.",
  "First point",
  "Another point",
  "Describe this image",
  "Describe this picture",
  "A word to learn",
  "What it means",
  "Another word",
  "What that one means",
  "This part",
  "What it is, and why it matters.",
  "Ask something the page has just taught",
  "The right answer",
  "A likely wrong one",
  // Quiz questions, as the quiz editor adds them.
  "New question",
  "First option",
  "Second option",
  "Another option",
  "First step",
  "Second step",
];

const STARTERS = new Set(STARTER_TEXTS);

/** Whether a whole field is still the words it was added with. */
export function isStarterText(value: string): boolean {
  return STARTERS.has(value.trim());
}

/** The words of some HTML, for looking for a starter sentence inside it. */
function wordsOf(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

/**
 * Whether a question — a practice one on a page, or a quiz's — still has a
 * prompt or an option it was added with.
 */
export function questionHasStarterText(question: {
  prompt: string;
  options?: readonly { text: string }[];
  items?: readonly { text: string }[];
}): boolean {
  return (
    isStarterText(question.prompt) ||
    (question.options ?? []).some((option) => isStarterText(option.text)) ||
    (question.items ?? []).some((item) => isStarterText(item.text))
  );
}

const STARTER_CHART_ROWS = ["First:40", "Second:25", "Third:35"];

/** The first block of a page that is not filled in yet, or null. DECISIONS 282. */
export function firstUnfinishedBlock(content: PageContent): Id | null {
  return content.blocks.find(isPlaceholderBlock)?.id ?? null;
}

/** Whether a block still holds what it was added with, so is not finished. */
export function isPlaceholderBlock(block: PageBlock): boolean {
  switch (block.kind) {
    case "TEXT":
      // Anywhere in it: typing after the stand-in keeps it. DECISIONS 238.
      return wordsOf(block.html).includes("Write this lesson.");
    case "IMAGE":
      return block.images.some(
        (image) => image.url === IMAGE_PLACEHOLDER_URL || isStarterText(image.alt),
      );
    case "VIDEO":
      return block.playbackUrl === VIDEO_PLACEHOLDER_URL;
    case "AUDIO":
      return block.fileUrl === AUDIO_PLACEHOLDER_URL;
    case "PDF":
      return block.fileUrl === PDF_PLACEHOLDER_URL;
    case "EMBED":
      return block.embedUrl === EMBED_PLACEHOLDER_URL;
    case "LABELLED_GRAPHIC":
      return (
        block.image.url === IMAGE_PLACEHOLDER_URL ||
        isStarterText(block.image.alt) ||
        block.markers.some((marker) => isStarterText(marker.text))
      );
    case "LIST":
      return block.items.some(isStarterText);
    case "QUESTION":
      return questionHasStarterText(block.question);
    case "FLASHCARDS":
      return block.cards.some(
        (card) => isStarterText(card.front.text) || isStarterText(card.back.text),
      );
    case "TABS":
      return block.items.some((item) => wordsOf(item.html).includes('What goes under "'));
    case "PROCESS":
      return (
        wordsOf(block.intro.html).includes("What the steps below add up to.") ||
        block.steps.some((step) =>
          wordsOf(step.html).includes("What happens at this step."),
        )
      );
    case "CHART":
      return (
        block.rows.length === STARTER_CHART_ROWS.length &&
        block.rows.every(
          (row, index) =>
            `${row.label}:${String(row.value)}` === STARTER_CHART_ROWS[index],
        )
      );
    case "DIVIDER":
    case "CONTINUE":
      return false;
  }
}
