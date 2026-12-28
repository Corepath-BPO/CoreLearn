import {
  CaretCircleDown,
  Cards,
  ChartBar,
  FilePdf,
  FrameCorners,
  ImageSquare,
  ListBullets,
  MapPin,
  Minus,
  Path,
  Question,
  SpeakerHigh,
  Tabs,
  TextAlignLeft,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";

import type { PageBlockKind } from "@corelearn/contracts";
import type { PhosphorIcon } from "@corelearn/ui/lib/icon";

/** The toolbar's four groups, in the order they sit on it. */
export type BlockGroup = "write" | "media" | "practice" | "layout";

export const BLOCK_GROUP_NAMES: Record<BlockGroup, string> = {
  write: "Write",
  media: "Media",
  practice: "Practice",
  layout: "Layout",
};

export type BlockKindEntry = {
  kind: PageBlockKind;
  /** The button's label, under its icon. */
  label: string;
  icon: PhosphorIcon;
  /** The tooltip, and the line under it in the / menu: what learners get. */
  hint: string;
  group: BlockGroup;
  /** Extra words the / menu matches on. */
  keywords: readonly string[];
};

/**
 * Every kind of block, one click each, as the toolbar and the / menu offer
 * them. COR-2 plan, section 3 ("Toolbar mapping").
 *
 * Fifteen kinds in four groups. Video, audio, PDF and embed are ordinary
 * blocks here, put anywhere on the page, rather than "parts" of their own.
 * Continue is "New screen": what the author sees is what learners get, a new
 * screen after a Continue button.
 */
export const BLOCK_TOOLBAR: readonly BlockKindEntry[] = [
  {
    kind: "TEXT",
    label: "Text",
    icon: TextAlignLeft,
    hint: "Paragraphs and headings. Also a note, a tip, a quote or two columns.",
    group: "write",
    keywords: ["paragraph", "heading", "note", "tip", "quote", "columns", "callout"],
  },
  {
    kind: "LIST",
    label: "List",
    icon: ListBullets,
    hint: "Bullets, numbers or a checklist.",
    group: "write",
    keywords: ["bullets", "numbered", "checklist"],
  },
  {
    kind: "IMAGE",
    label: "Image",
    icon: ImageSquare,
    hint: "A picture, one beside text, or several as a carousel or grid.",
    group: "write",
    keywords: ["picture", "photo", "gallery", "carousel"],
  },
  {
    kind: "VIDEO",
    label: "Video",
    icon: VideoCamera,
    hint: "Paste a YouTube or Vimeo link, or upload a file.",
    group: "media",
    keywords: ["youtube", "vimeo", "mp4", "film", "clip"],
  },
  {
    kind: "AUDIO",
    label: "Audio",
    icon: SpeakerHigh,
    hint: "A recording, with its transcript.",
    group: "media",
    keywords: ["recording", "podcast", "sound", "mp3"],
  },
  {
    kind: "PDF",
    label: "PDF",
    icon: FilePdf,
    hint: "A document, read page by page in the lesson.",
    group: "media",
    keywords: ["document", "file", "slides"],
  },
  {
    kind: "EMBED",
    label: "Embed",
    icon: FrameCorners,
    hint: "A page from another site, shown in the lesson.",
    group: "media",
    keywords: ["iframe", "website", "web", "browser"],
  },
  {
    kind: "QUESTION",
    label: "Question",
    icon: Question,
    hint: "A practice question, answered on the page. Not marked or recorded.",
    group: "practice",
    keywords: ["practice", "check", "quiz"],
  },
  {
    kind: "FLASHCARDS",
    label: "Flashcards",
    icon: Cards,
    hint: "Cards learners turn over: a word and what it means.",
    group: "practice",
    keywords: ["cards", "terms", "glossary"],
  },
  {
    kind: "TABS",
    label: "Tabs",
    icon: Tabs,
    hint: "Sections learners open one at a time, as tabs or an accordion.",
    group: "practice",
    keywords: ["accordion", "sections"],
  },
  {
    kind: "PROCESS",
    label: "Steps",
    icon: Path,
    hint: "A process learners step through, one step at a time.",
    group: "practice",
    keywords: ["process", "procedure", "how to"],
  },
  {
    kind: "LABELLED_GRAPHIC",
    label: "Labelled graphic",
    icon: MapPin,
    hint: "A picture with markers learners open.",
    group: "practice",
    keywords: ["hotspot", "markers", "diagram"],
  },
  {
    kind: "CHART",
    label: "Chart",
    icon: ChartBar,
    hint: "Bars, a line or a pie, from a few numbers.",
    group: "practice",
    keywords: ["graph", "pie", "bars", "data"],
  },
  {
    kind: "DIVIDER",
    label: "Divider",
    icon: Minus,
    hint: "A line across the page.",
    group: "layout",
    keywords: ["line", "separator", "rule"],
  },
  {
    kind: "CONTINUE",
    label: "New screen",
    icon: CaretCircleDown,
    hint: "Learners press Continue to see what comes after it.",
    group: "layout",
    keywords: ["continue", "break", "split", "page", "next"],
  },
];

export const BLOCK_ENTRY = Object.fromEntries(
  BLOCK_TOOLBAR.map((entry) => [entry.kind, entry]),
) as Record<PageBlockKind, BlockKindEntry>;
