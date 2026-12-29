"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  CaretCircleDown,
  CaretDown,
  Cards,
  ChartBar,
  Copy,
  FilePdf,
  FrameCorners,
  ImageSquare,
  ListBullets,
  Lock,
  MapPin,
  Minus,
  Path,
  Plus,
  Question,
  Scissors,
  SpeakerHigh,
  Tabs,
  TextAlignLeft,
  Trash,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";
import {
  AUDIO_PLACEHOLDER_URL,
  EMBED_PLACEHOLDER_URL,
  FILE_RULES,
  PDF_PLACEHOLDER_URL,
  PageBlockSchema,
  newBlock,
  type AudioBlock,
  type ChartBlock,
  type EmbedBlock,
  type FlashcardsBlock,
  type ImageBlock,
  type ListBlock,
  type PageBlock,
  type PageBlockKind,
  type PageContent,
  type PdfBlock,
  type PracticeQuestion,
  type QuestionBlock,
  type QuestionType,
  type TabsBlock,
  type TextBlock,
  type VideoBlock,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { RichTextEditor } from "@corelearn/ui/components/rich-text-editor";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { Textarea } from "@corelearn/ui/components/textarea";
import { Toolbar, ToolbarButton } from "@corelearn/ui/components/toolbar";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@corelearn/ui/components/tooltip";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { newId } from "@/features/admin/builder/block-id";
import {
  READING_BLOCK_KINDS,
  blocksOfParts,
  editorPartsOf,
  insertPart,
  isStandInText,
  startsScreen,
  withScreenStart,
  joinWithPrevious,
  movePart,
  newPart,
  removePart,
  shownAsHint,
  splitPart,
  withBlocks,
  type EditorPart,
} from "@/features/admin/builder/part-blocks";
import { WatchShare, learnerLine } from "@/features/admin/builder/watch-share";
import type { PartKind } from "@/features/player/lesson-parts";
import { FileAddressField } from "@/features/admin/builder/file-address-field";
import {
  ChartFields,
  FlashcardsFields,
  LabelledGraphicFields,
  ProcessFields,
  TabsFields,
} from "@/features/admin/builder/interactive-block-fields";
import {
  AnswerFields,
  QUESTION_LABELS,
  blankQuestion,
} from "@/features/admin/builder/quiz-editor";
import { VideoContentEditor } from "@/features/admin/builder/video-content-editor";
import { UploadButton } from "@/features/files/upload-button";
import { describeRules } from "@/lib/check-upload";
import { starterAddress, starterField } from "@/features/admin/builder/starter-field";

/** Each kind of block: what it is called, its icon, and a line on what it is for. */
export const BLOCK_KINDS: { kind: PageBlockKind; label: string; icon: PhosphorIcon }[] = [
  { kind: "TEXT", label: "Text", icon: TextAlignLeft },
  { kind: "LIST", label: "List", icon: ListBullets },
  { kind: "IMAGE", label: "Image", icon: ImageSquare },
  { kind: "VIDEO", label: "Video", icon: VideoCamera },
  { kind: "AUDIO", label: "Audio", icon: SpeakerHigh },
  { kind: "PDF", label: "PDF", icon: FilePdf },
  { kind: "EMBED", label: "Embed", icon: FrameCorners },
  { kind: "QUESTION", label: "Question", icon: Question },
  { kind: "FLASHCARDS", label: "Flashcards", icon: Cards },
  { kind: "TABS", label: "Tabs", icon: Tabs },
  { kind: "PROCESS", label: "Process", icon: Path },
  { kind: "LABELLED_GRAPHIC", label: "Labelled graphic", icon: MapPin },
  { kind: "CHART", label: "Chart", icon: ChartBar },
  { kind: "DIVIDER", label: "Divider", icon: Minus },
  { kind: "CONTINUE", label: "Continue", icon: CaretCircleDown },
];

const KIND = Object.fromEntries(
  BLOCK_KINDS.map((entry) => [entry.kind, entry]),
) as Record<PageBlockKind, (typeof BLOCK_KINDS)[number]>;

/** The question types a practice question can be: everything a browser can mark. */
const PRACTICE_TYPES: PracticeQuestion["type"][] = [
  "SINGLE",
  "MULTIPLE",
  "TRUE_FALSE",
  "FILL_BLANK",
  "ORDERING",
  "MATCHING",
];

/**
 * What stops a page being saved, in the author's words, or null if nothing.
 *
 * Checked here so Save can say what is missing before the API refuses it on
 * a field path nobody would recognise.
 */
export function pageProblem(content: PageContent): string | null {
  const parts = editorPartsOf(content.blocks);
  const placed = parts.flatMap((part, partIndex) =>
    part.blocks.map((block, blockIndex) => ({
      block,
      where:
        part.blocks.length === 1
          ? `Part ${String(partIndex + 1)}`
          : `Part ${String(partIndex + 1)}, block ${String(blockIndex + 1)}`,
    })),
  );
  for (const { block, where } of placed) {
    switch (block.kind) {
      case "IMAGE":
        if (block.images.some((image) => image.alt.trim() === "")) {
          return `${where}: say what each image shows.`;
        }
        break;
      case "LIST":
        if (block.items.some((item) => item.trim() === "")) {
          return `${where}: a point in the list is empty.`;
        }
        break;
      case "QUESTION":
        if (block.question.prompt.trim() === "")
          return `${where}: the question is empty.`;
        if (block.image?.alt.trim() === "") {
          return `${where}: say what the picture shows.`;
        }
        break;
      case "FLASHCARDS":
        for (const card of block.cards) {
          if (card.front.text.trim() === "" || card.back.text.trim() === "") {
            return `${where}: every card needs words on both sides.`;
          }
          if (
            [card.front.image, card.back.image].some((image) => image?.alt.trim() === "")
          ) {
            return `${where}: say what each picture shows.`;
          }
        }
        break;
      case "TABS":
        if (block.items.some((item) => item.title.trim() === "")) {
          return `${where}: every ${block.layout === "TABS" ? "tab" : "section"} needs a title.`;
        }
        if (block.items.some((item) => item.image?.alt.trim() === "")) {
          return `${where}: say what each picture shows.`;
        }
        break;
      case "PROCESS":
        if (block.intro.title.trim() === "")
          return `${where}: the introduction needs a heading.`;
        if (block.steps.some((step) => step.title.trim() === "")) {
          return `${where}: every step needs a title.`;
        }
        if (block.steps.some((step) => step.image?.alt.trim() === "")) {
          return `${where}: say what each picture shows.`;
        }
        break;
      case "LABELLED_GRAPHIC":
        if (block.image.alt.trim() === "") return `${where}: say what the picture shows.`;
        if (block.markers.some((marker) => marker.title.trim() === "")) {
          return `${where}: every marker needs a label.`;
        }
        break;
      case "CHART":
        if (block.rows.some((row) => row.label.trim() === "")) {
          return `${where}: every row of the chart needs a label.`;
        }
        break;
      case "TEXT":
      case "VIDEO":
      case "AUDIO":
      case "PDF":
      case "EMBED":
      case "DIVIDER":
      case "CONTINUE":
        break;
    }
  }
  return null;
}

/** The style choices a block offers in its header, or null for those it has none. */
export function styleChoice(block: PageBlock): {
  label: string;
  value: string;
  options: [string, string][];
  apply: (value: string) => PageBlock;
} | null {
  switch (block.kind) {
    case "TEXT":
      return {
        label: "Text style",
        value: block.style,
        options: [
          ["PLAIN", "Plain"],
          ["TWO_COLUMN", "Two columns"],
          ["NOTE", "Note"],
          ["TIP", "Tip"],
          ["QUOTE", "Quote"],
        ],
        apply: (value) => ({ ...block, style: value as TextBlock["style"] }),
      };
    case "LIST":
      return {
        label: "List style",
        value: block.style,
        options: [
          ["BULLETED", "Bullets"],
          ["NUMBERED", "Numbered"],
          ["CHECKLIST", "Checklist"],
        ],
        apply: (value) => ({ ...block, style: value as ListBlock["style"] }),
      };
    case "IMAGE":
      return {
        label: "Image layout",
        value: block.layout,
        options: [
          ["CENTERED", "Centred"],
          ["FULL_WIDTH", "Full width"],
          ["BESIDE_TEXT_LEFT", "Image left, text right"],
          ["BESIDE_TEXT_RIGHT", "Text left, image right"],
          ["TEXT_ON_IMAGE", "Text on the image"],
          ["CAROUSEL", "Carousel"],
          ["GRID", "Grid"],
        ],
        apply: (value) => {
          const layout = value as ImageBlock["layout"];
          const withText =
            layout === "BESIDE_TEXT_LEFT" ||
            layout === "BESIDE_TEXT_RIGHT" ||
            layout === "TEXT_ON_IMAGE";
          return {
            ...block,
            layout,
            html: withText
              ? (block.html ?? "<p>Say what the picture shows.</p>")
              : block.html,
          };
        },
      };
    case "DIVIDER":
      return {
        label: "Divider style",
        value: block.style,
        options: [
          ["LINE", "Line"],
          ["NUMBERED", "Numbered"],
        ],
        apply: (value) => ({ ...block, style: value as "LINE" | "NUMBERED" }),
      };
    case "QUESTION":
      return {
        label: "Question type",
        value: block.question.type,
        options: PRACTICE_TYPES.map((type) => [type, QUESTION_LABELS[type]]),
        apply: (value) => {
          // A new question of that type, keeping what was asked and why.
          const fresh = blankQuestion(value as QuestionType, 0) as PracticeQuestion;
          return {
            ...block,
            question: {
              ...fresh,
              prompt: block.question.prompt,
              explanation: block.question.explanation,
              points: 1,
            },
          };
        },
      };
    case "FLASHCARDS":
      return {
        label: "Card layout",
        value: block.layout,
        options: [
          ["GRID", "All at once"],
          ["STACK", "One at a time"],
        ],
        apply: (value) => ({ ...block, layout: value as FlashcardsBlock["layout"] }),
      };
    case "TABS":
      return {
        label: "Shown as",
        value: block.layout,
        options: [
          ["TABS", "Tabs"],
          ["ACCORDION", "Accordion"],
        ],
        apply: (value) => ({ ...block, layout: value as TabsBlock["layout"] }),
      };
    case "CHART":
      return {
        label: "Chart type",
        value: block.chart,
        options: [
          ["BAR", "Bars"],
          ["LINE", "Line"],
          ["PIE", "Pie"],
          ["DONUT", "Ring"],
          ["HALF_DONUT", "Half ring"],
        ],
        apply: (value) => ({ ...block, chart: value as ChartBlock["chart"] }),
      };
    case "VIDEO":
    case "AUDIO":
    case "PDF":
    case "EMBED":
    case "CONTINUE":
    case "PROCESS":
    case "LABELLED_GRAPHIC":
      return null;
  }
}

const EMPTY_PAGE_HEADING = "empty-page-heading";

/**
 * Puts focus on the first heading of the page: the first part's, or the one
 * that says there is nothing yet. For when the editor takes the place of the
 * button that opened it.
 */
export function focusPageStart() {
  const heading =
    document.getElementById("part-1-heading") ??
    document.getElementById(EMPTY_PAGE_HEADING);
  heading?.focus();
}

/** A part's icon, in its header, the strip and the New part menu. */
const PART_ICON: Record<PartKind, PhosphorIcon> = {
  reading: TextAlignLeft,
  video: VideoCamera,
  audio: SpeakerHigh,
  pdf: FilePdf,
  embed: FrameCorners,
};

/** The five kinds of part, each with what learners get from it: "New part". */
const PART_KINDS: { kind: PartKind; label: string; line: string }[] = [
  {
    kind: "reading",
    label: "Reading",
    line: "Text, lists, pictures and questions. Next works straight away.",
  },
  {
    kind: "video",
    label: "Video",
    line: "A video, where you put it in the lesson. You choose how much has to be watched.",
  },
  { kind: "pdf", label: "PDF", line: "A document in the built-in viewer, page by page." },
  {
    kind: "audio",
    label: "Audio",
    line: "A recording and its transcript. You choose how much has to be heard.",
  },
  {
    kind: "embed",
    label: "Embed",
    line: "A page from another site, shown in the lesson.",
  },
];

const PART_NAME = Object.fromEntries(
  PART_KINDS.map((entry) => [entry.kind, entry.label]),
) as Record<PartKind, string>;

/** "Add to this part", in the order the toolbar shows them; the rest under More. */
const READING_MAIN: PageBlockKind[] = [
  "TEXT",
  "LIST",
  "IMAGE",
  "QUESTION",
  "FLASHCARDS",
  "TABS",
  "PROCESS",
];
const READING_MORE = READING_BLOCK_KINDS.filter((kind) => !READING_MAIN.includes(kind));

/** How much of a part's video or recording has to be played, or null. */
function shareOf(part: EditorPart): number | null {
  const [block] = part.blocks;
  return block?.kind === "VIDEO" || block?.kind === "AUDIO"
    ? block.requiredPercent
    : null;
}

/**
 * A lesson, part by part, as learners page through it. DECISIONS 276.
 *
 * Each part is a card: a reading part holds the blocks written together on
 * one screen, with "Add to this part" under them and "Split here" between
 * them; a video, recording, PDF or embed is a part of its own, with its fields
 * and, for the first two, how much has to be played. "New part" goes between
 * parts. The strip at the top is the same parts in a line, as learners will
 * meet them.
 *
 * Nothing about parts is stored: every change is written back as the page's
 * blocks (part-blocks.ts), and typing in a block changes only that block, so
 * opening a lesson never changes it. The lesson editor above holds the draft
 * until Save.
 */
export function PageEditor({
  content,
  arriveAt,
  blockBar,
  onChange,
}: {
  /**
   * The page. Its blocks may be none at all, for a lesson started from
   * scratch: the editor is then an empty page waiting for its first block.
   */
  content: PageContent;
  /**
   * A block to bring into view and mark when the page opens, as one just
   * added is: where the publish checklist sent the author. DECISIONS 289.
   */
  arriveAt?: string | undefined;
  /**
   * Where to draw the bar of blocks, which adds to the end of the lesson:
   * an element the lesson editor keeps docked under the lesson. Null until
   * that element exists. DECISIONS 304.
   */
  blockBar: HTMLElement | null;
  onChange: (next: PageContent) => void;
}) {
  const [arrived, setArrived] = useState<string | null>(arriveAt ?? null);
  const parts = editorPartsOf(content.blocks);
  const onlyBlock = parts.length === 1 && parts[0]?.blocks.length === 1;

  function setParts(next: EditorPart[], arrive?: string) {
    onChange({ ...content, blocks: blocksOfParts(next, newId) });
    if (arrive !== undefined) setArrived(arrive);
  }

  function setBlock(next: PageBlock) {
    onChange({
      ...content,
      blocks: content.blocks.map((block) => (block.id === next.id ? next : block)),
    });
  }

  function addPart(at: number, kind: PartKind) {
    const part = newPart(kind, newId);
    setParts(insertPart(parts, at, part), part.blocks[0]?.id);
  }

  /**
   * A block from the bar: the last thing in the lesson. Written as a block
   * rather than through the parts, which work the rest out — it joins a
   * reading part it lands under, and a video, recording, PDF or embed is a
   * part of its own.
   */
  function addAtEnd(kind: PageBlockKind) {
    const block = newBlock(kind, newId());
    onChange({ ...content, blocks: [...content.blocks, block] });
    setArrived(block.id);
  }

  return (
    <div className="space-y-4">
      {parts.length > 0 ? <PartStrip parts={parts} /> : null}

      <ol className="space-y-3" aria-label="Parts of this lesson">
        {parts.map((part, index) => (
          <li key={part.blocks[0]?.id ?? String(index)} className="space-y-3">
            <PartCard
              part={part}
              index={index}
              count={parts.length}
              joinable={part.kind === "reading" && parts[index - 1]?.kind === "reading"}
              newScreen={startsScreen(parts, index)}
              onNewScreen={(starts) => {
                setParts(withScreenStart(parts, index, starts, newId));
              }}
              arrived={arrived}
              onlyBlock={onlyBlock}
              onBlock={setBlock}
              onBlocks={(blocks, arrive) => {
                setParts(withBlocks(parts, index, blocks), arrive);
              }}
              onMove={(delta) => {
                setParts(movePart(parts, index, delta));
              }}
              onRemove={() => {
                setParts(removePart(parts, index));
              }}
              onJoin={() => {
                setParts(joinWithPrevious(parts, index));
              }}
              onSplit={(at) => {
                setParts(splitPart(parts, index, at), part.blocks[at]?.id);
              }}
            />
            <NewPartMenu
              number={index + 2}
              last={index === parts.length - 1}
              onPick={(kind) => {
                addPart(index + 1, kind);
              }}
            />
          </li>
        ))}
      </ol>

      {parts.length > 0 ? null : (
        <div className="rounded-card border border-dashed border-border px-6 py-8 text-center">
          <h3
            id={EMPTY_PAGE_HEADING}
            tabIndex={-1}
            className="font-display text-lg focus-visible:outline-none"
          >
            Nothing in this lesson yet
          </h3>
          <p className="mx-auto max-w-md pt-1 text-sm text-pretty text-muted-foreground">
            Pick what it starts with from the bar at the bottom of the screen: text, a
            video, a question, or anything else there.
          </p>
        </div>
      )}

      {blockBar ? createPortal(<BlockBar onAdd={addAtEnd} />, blockBar) : null}
    </div>
  );
}

/** Every block the bar offers: all of them but Continue, which is a part's new screen. */
const BAR_KINDS = BLOCK_KINDS.filter((entry) => entry.kind !== "CONTINUE");

/** "text", "labelled graphic", "PDF": a block's name inside a sentence. */
function inSentence(label: string): string {
  return label === label.toUpperCase() ? label : label.toLowerCase();
}

/**
 * The bar of blocks docked along the bottom of a lesson. DECISIONS 304, 311.
 *
 * Every kind of block, one click away wherever the lesson has been scrolled
 * to, each added at the end. The buttons inside the lesson ("Add to this
 * part", "New part here", a block's own plus) are still how something is put
 * in the middle.
 *
 * Each block's name is written under its icon wherever there is room for all
 * fourteen, and always for a finger, which cannot open a tooltip: there the
 * bar scrolls sideways when it has to (the `named` variant, in globals.css).
 * Anywhere else the name is a tooltip, and a bar too narrow for one row of
 * icons is two rows of seven, so a mouse never has to scroll it. For a
 * keyboard it is one Tab stop. DECISIONS 306.
 */
export function BlockBar({ onAdd }: { onAdd: (kind: PageBlockKind) => void }) {
  return (
    <TooltipProvider>
      <div className="@container/blocks rounded-t-card border border-b-0 border-border bg-card">
        <Toolbar
          aria-label="Add a block to the end of this lesson"
          // 8px of room all round: a focus ring is drawn 4px outside its
          // button, and a bar that scrolls cuts off anything past its own edge.
          className="grid scroll-px-2 grid-cols-7 justify-items-center gap-y-1 overflow-x-auto p-2 @min-[39rem]/blocks:flex @min-[39rem]/blocks:justify-between named:flex named:justify-between"
        >
          {BAR_KINDS.map((entry) => (
            <BlockButton
              key={entry.kind}
              label={entry.label}
              icon={entry.icon}
              onAdd={() => {
                onAdd(entry.kind);
              }}
            />
          ))}
        </Toolbar>
      </div>
    </TooltipProvider>
  );
}

function BlockButton({
  label,
  icon: KindIcon,
  onAdd,
}: {
  label: string;
  icon: PhosphorIcon;
  onAdd: () => void;
}) {
  const [open, setOpen] = useState(false);
  const written = useRef<HTMLSpanElement>(null);

  return (
    // Equal places in a wide bar, so the icons are evenly spaced however long
    // their names are; the longest is a little wider than its place.
    <div className="flex shrink-0 justify-center @min-[65rem]/blocks:min-w-0 @min-[65rem]/blocks:flex-1">
      <Tooltip
        open={open}
        onOpenChange={(next) => {
          // Only where the name is not under the icon already. Asked of the page
          // because the tooltip is drawn outside the bar, where the bar's width
          // cannot style it.
          setOpen(next && written.current?.getClientRects().length === 0);
        }}
      >
        <TooltipTrigger asChild>
          <ToolbarButton
            type="button"
            className="group flex min-w-10 shrink-0 flex-col items-center gap-1 rounded-full named:rounded-control named:px-1 named:py-0.5"
            aria-label={`Add ${inSentence(label)} at the end of the lesson`}
            onClick={onAdd}
          >
            <span className="grid size-10 place-items-center rounded-full bg-foreground/8 transition-[background-color,color,scale] duration-150 ease-out group-hover:bg-primary/25 group-active:scale-92 group-active:bg-primary group-active:text-primary-foreground">
              <KindIcon size={20} weight={ICON_WEIGHT} aria-hidden />
            </span>
            <span
              ref={written}
              className="hidden min-w-12 text-center text-xs whitespace-nowrap text-muted-foreground group-hover:text-foreground named:block"
            >
              {label}
            </span>
          </ToolbarButton>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={6}>
          Add {inSentence(label)}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

/** The parts in a line, as learners meet them; each one takes you to its card. */
function PartStrip({ parts }: { parts: readonly EditorPart[] }) {
  return (
    <nav
      aria-label="Parts, in the order learners see them"
      className="rounded-card border border-border bg-muted/40 p-3"
    >
      <p className="pb-2 text-sm text-muted-foreground">
        The lesson, top to bottom. Learners scroll through it as one page, and get a new
        screen only where a part starts one:
      </p>
      <ol className="flex flex-wrap items-center gap-2">
        {parts.map((part, index) => {
          const Icon = PART_ICON[part.kind];
          const share = shareOf(part);
          const number = String(index + 1);
          return (
            <li key={part.blocks[0]?.id ?? number}>
              <button
                type="button"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm transition-colors duration-150 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                onClick={() => {
                  const card = document.getElementById(`part-${number}`);
                  card?.scrollIntoView({ behavior: "smooth", block: "start" });
                  document.getElementById(`part-${number}-heading`)?.focus({
                    preventScroll: true,
                  });
                }}
              >
                <span className="text-muted-foreground tabular-nums">{number}</span>
                <Icon size={14} weight={ICON_WEIGHT} aria-hidden />
                {PART_NAME[part.kind]}
                {share !== null ? (
                  <span className="inline-flex items-center gap-0.5 text-xs text-warning-foreground">
                    <Lock size={12} weight={ICON_WEIGHT} aria-hidden />
                    {share === 100 ? "all" : `${String(share)}%`}
                    <span className="sr-only"> has to be played</span>
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function PartCard({
  part,
  index,
  count,
  joinable,
  newScreen,
  onNewScreen,
  arrived,
  onlyBlock,
  onBlock,
  onBlocks,
  onMove,
  onRemove,
  onJoin,
  onSplit,
}: {
  part: EditorPart;
  index: number;
  count: number;
  /** A reading part straight after another, which can be joined back onto it. */
  joinable: boolean;
  /** Whether learners get a new screen at this part. */
  newScreen: boolean;
  onNewScreen: (starts: boolean) => void;
  /** The block just added, to bring into view. */
  arrived: string | null;
  /** The page is one block, which cannot go. */
  onlyBlock: boolean;
  onBlock: (next: PageBlock) => void;
  onBlocks: (blocks: PageBlock[], arrive?: string) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onJoin: () => void;
  onSplit: (at: number) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const number = index + 1;
  const Icon = PART_ICON[part.kind];
  const [first] = part.blocks;
  const timed = first?.kind === "VIDEO" || first?.kind === "AUDIO" ? first : null;
  const media =
    part.kind === "video" ? "video" : part.kind === "audio" ? "recording" : null;
  const isNew = part.kind !== "reading" && arrived !== null && arrived === first?.id;

  // A part just added is brought into view, as a block just added is.
  useEffect(() => {
    if (isNew) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [isNew]);

  return (
    <section
      ref={ref}
      id={`part-${String(number)}`}
      aria-labelledby={`part-${String(number)}-heading`}
      className={cn(
        "scroll-mt-4 rounded-card border bg-card",
        isNew ? "border-primary" : "border-border",
      )}
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-border px-3 py-2">
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-control bg-primary-soft font-display text-sm text-primary-soft-foreground"
        >
          {number}
        </span>
        <h3
          id={`part-${String(number)}-heading`}
          tabIndex={-1}
          className="flex items-center gap-2 font-medium focus-visible:outline-none"
        >
          <Icon
            size={18}
            weight={ICON_WEIGHT}
            aria-hidden
            className="text-muted-foreground"
          />
          Part {number} · {PART_NAME[part.kind]}
        </h3>
        {index === 0 ? null : joinable ? (
          <span className="text-sm text-muted-foreground">starts a new screen</span>
        ) : (
          <Button
            type="button"
            variant={newScreen ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={newScreen}
            title={
              newScreen
                ? "Learners press Next to get to this part. Press to keep it on the same screen as the part before."
                : "Learners scroll on to this part. Press to put it on a new screen, after Next."
            }
            onClick={() => {
              onNewScreen(!newScreen);
            }}
          >
            {newScreen ? "Starts a new screen" : "Same screen"}
          </Button>
        )}

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          {timed && media ? (
            <WatchShare
              id={`share-${timed.id}`}
              media={media}
              value={timed.requiredPercent}
              onChange={(requiredPercent) => {
                onBlock({ ...timed, requiredPercent });
              }}
            />
          ) : null}
          {joinable ? (
            <Button type="button" variant="ghost" size="sm" onClick={onJoin}>
              Join with part {number - 1}
            </Button>
          ) : null}
          {/* Together, so a narrow screen wraps before them, not between them. */}
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move part ${String(number)} up`}
              disabled={index === 0}
              onClick={() => {
                onMove(-1);
              }}
            >
              <ArrowUp weight={ICON_WEIGHT} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move part ${String(number)} down`}
              disabled={index === count - 1}
              onClick={() => {
                onMove(1);
              }}
            >
              <ArrowDown weight={ICON_WEIGHT} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={
                count === 1
                  ? "A lesson needs at least one part"
                  : `Delete part ${String(number)}`
              }
              title={count === 1 ? "A lesson needs at least one part" : undefined}
              disabled={count === 1}
              className="text-destructive hover:text-destructive"
              onClick={onRemove}
            >
              <Trash weight={ICON_WEIGHT} />
            </Button>
          </div>
        </div>
      </header>

      <div className="p-4">
        {part.kind === "reading" ? (
          <ReadingPart
            part={part}
            number={number}
            arrived={arrived}
            onlyBlock={onlyBlock}
            onBlocks={onBlocks}
            onSplit={onSplit}
          />
        ) : first ? (
          <div className="space-y-4">
            <BlockFields
              block={first}
              idPrefix={`block-${first.id}`}
              onChange={onBlock}
            />
            {timed && media ? (
              <p className="text-sm text-pretty text-muted-foreground">
                What learners see under the {media}:{" "}
                <span className="font-medium text-foreground">
                  {learnerLine(timed.requiredPercent, media)}
                </span>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** A reading part's blocks, with Split here between them and Add under them. */
function ReadingPart({
  part,
  number,
  arrived,
  onlyBlock,
  onBlocks,
  onSplit,
}: {
  part: EditorPart;
  number: number;
  arrived: string | null;
  onlyBlock: boolean;
  onBlocks: (blocks: PageBlock[], arrive?: string) => void;
  onSplit: (at: number) => void;
}) {
  const blocks = part.blocks;

  function insert(at: number, kind: PageBlockKind) {
    const block = newBlock(kind, newId());
    onBlocks([...blocks.slice(0, at), block, ...blocks.slice(at)], block.id);
  }

  return (
    <div className="space-y-4">
      <ol className="space-y-2" aria-label={`Blocks in part ${String(number)}`}>
        {blocks.map((block, index) => (
          <BlockCard
            key={block.id}
            block={block}
            index={index}
            total={blocks.length}
            partNumber={number}
            justAdded={arrived === block.id}
            removable={!onlyBlock}
            onSplitBefore={
              index === 0
                ? null
                : () => {
                    onSplit(index);
                  }
            }
            onChange={(next) => {
              onBlocks(blocks.map((item, at) => (at === index ? next : item)));
            }}
            onMove={(delta) => {
              const target = index + delta;
              if (target < 0 || target >= blocks.length) return;
              const next = [...blocks];
              const [moved] = next.splice(index, 1);
              if (moved) next.splice(target, 0, moved);
              onBlocks(next);
            }}
            onDuplicate={() => {
              // A copy with its own id, parsed so a nested question keeps
              // the shape it had.
              const copy = PageBlockSchema.parse({
                ...structuredClone(block),
                id: newId(),
              });
              onBlocks(
                [...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)],
                copy.id,
              );
            }}
            onRemove={() => {
              onBlocks(blocks.filter((_item, at) => at !== index));
            }}
            onAddBelow={(kind) => {
              insert(index + 1, kind);
            }}
          />
        ))}
      </ol>

      <div className="rounded-card border border-dashed border-border p-3">
        <p className="pb-2 text-sm font-medium">Add to this part</p>
        <div className="flex flex-wrap gap-2">
          {READING_MAIN.map((kind) => {
            const { label, icon: KindIcon } = KIND[kind];
            return (
              <Button
                key={kind}
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Add ${label.toLowerCase()} to part ${String(number)}`}
                onClick={() => {
                  insert(blocks.length, kind);
                }}
              >
                <KindIcon weight={ICON_WEIGHT} aria-hidden />
                {label}
              </Button>
            );
          })}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                More
                <CaretDown weight={ICON_WEIGHT} aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {READING_MORE.map((kind) => {
                const { label, icon: KindIcon } = KIND[kind];
                return (
                  <DropdownMenuItem
                    key={kind}
                    onSelect={() => {
                      insert(blocks.length, kind);
                    }}
                  >
                    <KindIcon weight={ICON_WEIGHT} aria-hidden />
                    {label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}

/** "New part" after the last part, "New part here" between two. */
function NewPartMenu({
  number,
  last,
  onPick,
}: {
  /** The number the new part will have. */
  number: number;
  last: boolean;
  onPick: (kind: PartKind) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="border-dashed text-muted-foreground"
        >
          <Plus weight={ICON_WEIGHT} aria-hidden />
          {last ? "New part" : "New part here"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Adds part {number}, under the part before it
        </DropdownMenuLabel>
        {PART_KINDS.map((entry) => {
          const KindIcon = PART_ICON[entry.kind];
          return (
            <DropdownMenuItem
              key={entry.kind}
              className="items-start py-2"
              onSelect={() => {
                onPick(entry.kind);
              }}
            >
              <KindIcon weight={ICON_WEIGHT} aria-hidden className="mt-0.5" />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">{entry.label}</span>
                <span className="text-xs text-pretty text-muted-foreground">
                  {entry.line}
                </span>
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BlockCard({
  block,
  index,
  total,
  partNumber,
  justAdded,
  removable,
  onSplitBefore,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  onAddBelow,
}: {
  block: PageBlock;
  /** Its place in its part. */
  index: number;
  total: number;
  partNumber: number;
  justAdded: boolean;
  /** False for the page's only block. */
  removable: boolean;
  /** "Split here", above every block but a part's first. */
  onSplitBefore: (() => void) | null;
  onChange: (next: PageBlock) => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onAddBelow: (kind: PageBlockKind) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { label, icon: Icon } = KIND[block.kind];
  const style = styleChoice(block);
  const name = `Part ${String(partNumber)}, block ${String(index + 1)}, ${label}`;
  const hint = shownAsHint(block);

  // A block just added is brought into view, so adding one at the bottom of a
  // long page does not leave it out of sight.
  useEffect(() => {
    if (justAdded) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [justAdded]);

  return (
    <li aria-label={name} className="space-y-2">
      {onSplitBefore ? (
        <button
          type="button"
          className="group flex w-full items-center gap-3 rounded-control py-1 text-xs text-muted-foreground transition-colors duration-150 hover:text-primary-strong focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          onClick={onSplitBefore}
        >
          <span
            aria-hidden
            className="h-0 flex-1 border-t border-dashed border-border group-hover:border-primary"
          />
          <Scissors size={14} weight={ICON_WEIGHT} aria-hidden />
          Split here: the rest becomes part {partNumber + 1}, on a new screen
          <span
            aria-hidden
            className="h-0 flex-1 border-t border-dashed border-border group-hover:border-primary"
          />
        </button>
      ) : null}

      <div
        ref={ref}
        className={cn(
          "rounded-card border bg-background",
          justAdded ? "border-primary" : "border-border",
        )}
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
          <span className="flex items-center gap-2 text-sm font-medium">
            <Icon
              size={18}
              weight={ICON_WEIGHT}
              aria-hidden
              className="text-muted-foreground"
            />
            {label}
          </span>

          {style ? (
            <Select
              value={style.value}
              onValueChange={(value) => {
                onChange(style.apply(value));
              }}
            >
              <SelectTrigger
                aria-label={`${style.label}, ${name}`}
                size="sm"
                className="h-8 w-auto min-w-36"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {style.options.map(([value, text]) => (
                  <SelectItem key={value} value={value}>
                    {text}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          <div className="ml-auto flex items-center gap-0.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Add a block below ${name}`}
                >
                  <Plus weight={ICON_WEIGHT} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {READING_BLOCK_KINDS.map((kind) => {
                  const { label: kindLabel, icon: KindIcon } = KIND[kind];
                  return (
                    <DropdownMenuItem
                      key={kind}
                      onSelect={() => {
                        onAddBelow(kind);
                      }}
                    >
                      <KindIcon weight={ICON_WEIGHT} aria-hidden />
                      {kindLabel}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move ${name} up`}
              disabled={index === 0}
              onClick={() => {
                onMove(-1);
              }}
            >
              <ArrowUp weight={ICON_WEIGHT} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move ${name} down`}
              disabled={index === total - 1}
              onClick={() => {
                onMove(1);
              }}
            >
              <ArrowDown weight={ICON_WEIGHT} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Duplicate ${name}`}
              onClick={onDuplicate}
            >
              <Copy weight={ICON_WEIGHT} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={
                removable ? `Delete ${name}` : "A lesson needs at least one block"
              }
              title={removable ? undefined : "A lesson needs at least one block"}
              disabled={!removable}
              className="text-destructive hover:text-destructive"
              onClick={onRemove}
            >
              <Trash weight={ICON_WEIGHT} />
            </Button>
          </div>
        </div>

        <div className="space-y-2 p-4">
          <BlockFields block={block} idPrefix={`block-${block.id}`} onChange={onChange} />
          {hint ? <p className="text-sm text-primary-soft-foreground">{hint}</p> : null}
        </div>
      </div>
    </li>
  );
}

/**
 * The fields that differ per kind of block.
 *
 * `onPage` is the one-page editor (block-page.tsx): text sits on the page with
 * no box round it, a block just added takes the cursor, and a new video asks
 * for its link first.
 */
export function BlockFields({
  block,
  idPrefix,
  onChange,
  onPage = false,
  focusOnMount = false,
}: {
  block: PageBlock;
  idPrefix: string;
  onChange: (next: PageBlock) => void;
  onPage?: boolean;
  focusOnMount?: boolean;
}) {
  switch (block.kind) {
    case "TEXT":
      return (
        <RichTextEditor
          label="Text"
          chrome={onPage ? "bare" : "boxed"}
          focusOnMount={focusOnMount}
          // Still the stand-in: shown empty, so typing replaces it. DECISIONS 238.
          content={isStandInText(block.html) ? "" : block.html}
          placeholder={
            isStandInText(block.html)
              ? "Write this lesson."
              : "Write this part of the lesson."
          }
          onChange={(html) => {
            onChange({ ...block, html });
          }}
        />
      );
    case "LIST":
      return <ListFields block={block} idPrefix={idPrefix} onChange={onChange} />;
    case "IMAGE":
      return <ImageFields block={block} idPrefix={idPrefix} onChange={onChange} />;
    case "VIDEO":
      return (
        <VideoFields
          block={block}
          idPrefix={idPrefix}
          onChange={onChange}
          linkFirst={onPage}
          focusOnMount={focusOnMount}
        />
      );
    case "AUDIO":
      return <AudioFields block={block} idPrefix={idPrefix} onChange={onChange} />;
    case "PDF":
      return <PdfFields block={block} idPrefix={idPrefix} onChange={onChange} />;
    case "EMBED":
      return <EmbedFields block={block} idPrefix={idPrefix} onChange={onChange} />;
    case "DIVIDER":
      return (
        <p className="text-sm text-muted-foreground">
          {block.style === "NUMBERED"
            ? "A line with the part's number on it, counted down the page."
            : "A line across the page, between one part and the next."}
        </p>
      );
    case "CONTINUE":
      return (
        <div className="max-w-sm">
          <Label htmlFor={`${idPrefix}-label`}>Button</Label>
          <Input
            id={`${idPrefix}-label`}
            value={block.label}
            className="mt-2"
            onChange={(event) => {
              onChange({ ...block, label: event.target.value || "Continue" });
            }}
          />
          <p className="pt-1.5 text-sm text-pretty text-muted-foreground">
            Everything below stays hidden until learners press it.
          </p>
        </div>
      );
    case "QUESTION":
      return <QuestionFields block={block} idPrefix={idPrefix} onChange={onChange} />;
    case "FLASHCARDS":
      return <FlashcardsFields block={block} idPrefix={idPrefix} onChange={onChange} />;
    case "TABS":
      return <TabsFields block={block} idPrefix={idPrefix} onChange={onChange} />;
    case "PROCESS":
      return <ProcessFields block={block} idPrefix={idPrefix} onChange={onChange} />;
    case "LABELLED_GRAPHIC":
      return (
        <LabelledGraphicFields block={block} idPrefix={idPrefix} onChange={onChange} />
      );
    case "CHART":
      return <ChartFields block={block} idPrefix={idPrefix} onChange={onChange} />;
  }
}

function ListFields({
  block,
  idPrefix,
  onChange,
}: {
  block: ListBlock;
  idPrefix: string;
  onChange: (next: ListBlock) => void;
}) {
  return (
    <div className="space-y-2">
      {block.items.map((item, index) => (
        <div key={index} className="flex items-center gap-2">
          <Label htmlFor={`${idPrefix}-item-${String(index)}`} className="sr-only">
            Point {index + 1}
          </Label>
          <Input
            id={`${idPrefix}-item-${String(index)}`}
            {...starterField(item)}
            onChange={(event) => {
              onChange({
                ...block,
                items: block.items.map((value, at) =>
                  at === index ? event.target.value : value,
                ),
              });
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove point ${String(index + 1)}`}
            disabled={block.items.length === 1}
            onClick={() => {
              onChange({
                ...block,
                items: block.items.filter((_value, at) => at !== index),
              });
            }}
          >
            <Trash weight={ICON_WEIGHT} />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="-ml-3"
        onClick={() => {
          onChange({ ...block, items: [...block.items, "Another point"] });
        }}
      >
        <Plus weight={ICON_WEIGHT} aria-hidden />
        Add a point
      </Button>
    </div>
  );
}

function ImageFields({
  block,
  idPrefix,
  onChange,
}: {
  block: ImageBlock;
  idPrefix: string;
  onChange: (next: ImageBlock) => void;
}) {
  const several = block.layout === "CAROUSEL" || block.layout === "GRID";
  const shown = several ? block.images : block.images.slice(0, 1);

  function setImage(index: number, patch: Partial<ImageBlock["images"][number]>) {
    onChange({
      ...block,
      images: block.images.map((image, at) =>
        at === index ? { ...image, ...patch } : image,
      ),
    });
  }

  return (
    <div className="space-y-5">
      {shown.map((image, index) => (
        <div key={index} className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served by the API rather than next/image */}
          <img
            src={image.url}
            alt=""
            className="aspect-video w-full rounded-control border border-border bg-muted object-cover"
          />
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <UploadButton
                id={`${idPrefix}-image-${String(index)}`}
                label={several ? `Upload image ${String(index + 1)}` : "Upload the image"}
                params={{ purpose: "LESSON_IMAGE" }}
                rules={FILE_RULES.LESSON_IMAGE}
                onUploaded={(file) => {
                  setImage(index, { url: file.url });
                }}
              >
                Upload an image
              </UploadButton>
              {several && block.images.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    onChange({
                      ...block,
                      images: block.images.filter((_item, at) => at !== index),
                    });
                  }}
                >
                  <Trash weight={ICON_WEIGHT} aria-hidden />
                  Remove
                </Button>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              {describeRules(FILE_RULES.LESSON_IMAGE)}.
            </p>
            <div>
              <Label htmlFor={`${idPrefix}-alt-${String(index)}`}>What it shows</Label>
              <Input
                id={`${idPrefix}-alt-${String(index)}`}
                {...starterField(image.alt, "Read aloud to anyone who cannot see it")}
                className="mt-2"
                aria-invalid={image.alt.trim() === ""}
                onChange={(event) => {
                  setImage(index, { alt: event.target.value });
                }}
              />
              {image.alt.trim() === "" ? (
                <p role="alert" className="pt-1.5 text-sm text-destructive">
                  Say what it shows, for anyone who cannot see it.
                </p>
              ) : null}
            </div>
            <div>
              <Label htmlFor={`${idPrefix}-caption-${String(index)}`}>Caption</Label>
              <Input
                id={`${idPrefix}-caption-${String(index)}`}
                value={image.caption ?? ""}
                className="mt-2"
                placeholder="Optional"
                onChange={(event) => {
                  setImage(index, {
                    caption: event.target.value.trim() === "" ? null : event.target.value,
                  });
                }}
              />
            </div>
          </div>
        </div>
      ))}

      {several ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            const first = block.images[0];
            onChange({
              ...block,
              images: [
                ...block.images,
                { url: first?.url ?? "", alt: "Describe this image", caption: null },
              ],
            });
          }}
        >
          <Plus weight={ICON_WEIGHT} aria-hidden />
          Add an image
        </Button>
      ) : null}

      {block.html !== null &&
      (block.layout === "BESIDE_TEXT_LEFT" ||
        block.layout === "BESIDE_TEXT_RIGHT" ||
        block.layout === "TEXT_ON_IMAGE") ? (
        <RichTextEditor
          label="Text beside the image"
          content={block.html}
          placeholder="Say what the picture shows."
          onChange={(html) => {
            onChange({ ...block, html });
          }}
        />
      ) : null}
    </div>
  );
}

function VideoFields({
  block,
  idPrefix,
  onChange,
  linkFirst = false,
  focusOnMount = false,
}: {
  block: VideoBlock;
  idPrefix: string;
  onChange: (next: VideoBlock) => void;
  linkFirst?: boolean;
  focusOnMount?: boolean;
}) {
  return (
    <div className="space-y-5">
      <VideoContentEditor
        content={block}
        idPrefix={idPrefix}
        onChange={onChange}
        linkFirst={linkFirst}
        focusOnMount={focusOnMount}
        durationField={(lengthRead) => (
          <SecondsField
            // Remounted when the preview reads the length, so it shows it.
            key={lengthRead}
            id={`${idPrefix}-duration`}
            label="Length"
            value={block.durationSeconds}
            onChange={(durationSeconds) => {
              onChange({ ...block, durationSeconds });
            }}
          />
        )}
      />
    </div>
  );
}

function AudioFields({
  block,
  idPrefix,
  onChange,
}: {
  block: AudioBlock;
  idPrefix: string;
  onChange: (next: AudioBlock) => void;
}) {
  return (
    <div className="space-y-4">
      <FileAddressField
        id={`${idPrefix}-audio`}
        label="Audio file"
        help="Upload a recording, or paste where it already lives."
        value={block.fileUrl}
        starter={AUDIO_PLACEHOLDER_URL}
        purpose="LESSON_AUDIO"
        rules={FILE_RULES.LESSON_AUDIO}
        uploadLabel="Upload the audio file"
        onChange={(fileUrl) => {
          onChange({ ...block, fileUrl });
        }}
      />
      <SecondsField
        id={`${idPrefix}-audio-duration`}
        label="Length"
        value={block.durationSeconds}
        onChange={(durationSeconds) => {
          onChange({ ...block, durationSeconds });
        }}
      />
      <div>
        <Label htmlFor={`${idPrefix}-audio-transcript`}>Transcript</Label>
        <Textarea
          id={`${idPrefix}-audio-transcript`}
          rows={5}
          value={block.transcript ?? ""}
          className="mt-2"
          placeholder="Paste the transcript"
          onChange={(event) => {
            onChange({
              ...block,
              transcript: event.target.value.trim() === "" ? null : event.target.value,
            });
          }}
        />
      </div>
    </div>
  );
}

function PdfFields({
  block,
  idPrefix,
  onChange,
}: {
  block: PdfBlock;
  idPrefix: string;
  onChange: (next: PdfBlock) => void;
}) {
  return (
    <div className="space-y-4">
      <FileAddressField
        id={`${idPrefix}-pdf`}
        label="File"
        help="Upload the document, or paste where it already lives."
        value={block.fileUrl}
        starter={PDF_PLACEHOLDER_URL}
        purpose="LESSON_PDF"
        rules={FILE_RULES.LESSON_PDF}
        uploadLabel="Upload the PDF"
        onChange={(fileUrl) => {
          onChange({ ...block, fileUrl });
        }}
      />
      <div className="max-w-40">
        <Label htmlFor={`${idPrefix}-pages`}>Pages</Label>
        <Input
          id={`${idPrefix}-pages`}
          type="number"
          min={1}
          value={block.pageCount}
          className="mt-2"
          onChange={(event) => {
            onChange({
              ...block,
              pageCount: Math.max(1, Number(event.target.value) || 1),
            });
          }}
        />
      </div>
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={block.downloadable}
          className="size-4 accent-[var(--primary)]"
          onChange={(event) => {
            onChange({ ...block, downloadable: event.target.checked });
          }}
        />
        <span>Learners can download it</span>
      </label>
    </div>
  );
}

function EmbedFields({
  block,
  idPrefix,
  onChange,
}: {
  block: EmbedBlock;
  idPrefix: string;
  onChange: (next: EmbedBlock) => void;
}) {
  const address = starterAddress(block.embedUrl, EMBED_PLACEHOLDER_URL, "https://…");
  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor={`${idPrefix}-embed`}>Page URL</Label>
        <Input
          id={`${idPrefix}-embed`}
          value={address.value}
          placeholder={address.placeholder}
          className="mt-2"
          onChange={(event) => {
            onChange({ ...block, embedUrl: address.stored(event.target.value) });
          }}
        />
        <p className="pt-1.5 text-sm text-muted-foreground">
          Shown in a sandboxed frame. Pages that refuse to be framed will not load — check
          it before publishing.
        </p>
      </div>
      <div className="max-w-40">
        <Label htmlFor={`${idPrefix}-aspect`}>Shape</Label>
        <Select
          value={block.aspectRatio}
          onValueChange={(value) => {
            onChange({ ...block, aspectRatio: value as EmbedBlock["aspectRatio"] });
          }}
        >
          <SelectTrigger id={`${idPrefix}-aspect`} className="mt-2 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="16/9">Widescreen</SelectItem>
            <SelectItem value="4/3">4 by 3</SelectItem>
            <SelectItem value="1/1">Square</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function QuestionFields({
  block,
  idPrefix,
  onChange,
}: {
  block: QuestionBlock;
  idPrefix: string;
  onChange: (next: QuestionBlock) => void;
}) {
  const question = block.question;

  function setQuestion(next: PracticeQuestion) {
    onChange({ ...block, question: next });
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor={`${idPrefix}-prompt`}>Question</Label>
        <Textarea
          id={`${idPrefix}-prompt`}
          rows={2}
          {...starterField(question.prompt)}
          className="mt-2"
          onChange={(event) => {
            setQuestion({ ...question, prompt: event.target.value });
          }}
        />
      </div>

      <AnswerFields
        question={question}
        // The answer fields edit the question in its own type, so what comes
        // back is the same practice type that went in.
        onChange={(next) => {
          setQuestion(next as PracticeQuestion);
        }}
      />

      <div>
        <Label htmlFor={`${idPrefix}-why`}>Why, shown after answering</Label>
        <Input
          id={`${idPrefix}-why`}
          value={question.explanation ?? ""}
          className="mt-2"
          placeholder="Optional, but it is the part that teaches"
          onChange={(event) => {
            setQuestion({
              ...question,
              explanation: event.target.value.trim() === "" ? null : event.target.value,
            });
          }}
        />
      </div>

      <p className="text-sm text-pretty text-muted-foreground">
        Practice only: learners see straight away whether they were right, and nothing is
        recorded. A question that has to count belongs in a Quiz lesson.
      </p>
    </div>
  );
}

/** Seconds stored, minutes and seconds typed. */
export function SecondsField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (seconds: number) => void;
}) {
  const [minutes, setMinutes] = useState(String(Math.floor(value / 60)));
  const [seconds, setSeconds] = useState(String(value % 60));

  function commit(nextMinutes: string, nextSeconds: string) {
    const total = (Number(nextMinutes) || 0) * 60 + (Number(nextSeconds) || 0);
    onChange(Math.max(1, total));
  }

  return (
    <fieldset>
      <legend className="pb-2 text-sm font-medium">{label}</legend>
      <div className="flex items-end gap-3">
        <div className="max-w-24">
          <Label htmlFor={`${id}-min`} className="text-xs text-muted-foreground">
            Minutes
          </Label>
          <Input
            id={`${id}-min`}
            type="number"
            min={0}
            value={minutes}
            className="mt-1"
            onChange={(event) => {
              setMinutes(event.target.value);
              commit(event.target.value, seconds);
            }}
          />
        </div>
        <div className="max-w-24">
          <Label htmlFor={`${id}-sec`} className="text-xs text-muted-foreground">
            Seconds
          </Label>
          <Input
            id={`${id}-sec`}
            type="number"
            min={0}
            max={59}
            value={seconds}
            className="mt-1"
            onChange={(event) => {
              setSeconds(event.target.value);
              commit(minutes, event.target.value);
            }}
          />
        </div>
      </div>
    </fieldset>
  );
}
