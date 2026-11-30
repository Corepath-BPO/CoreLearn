"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CaretCircleDown,
  Cards,
  ChartBar,
  Copy,
  FilePdf,
  FrameCorners,
  ImageSquare,
  ListBullets,
  MapPin,
  Minus,
  Path,
  Plus,
  Question,
  SpeakerHigh,
  Tabs,
  TextAlignLeft,
  Trash,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";
import {
  AUDIO_PLACEHOLDER_URL,
  FILE_RULES,
  PDF_PLACEHOLDER_URL,
  PageBlockSchema,
  TEXT_PLACEHOLDER_HTML,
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
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { newId } from "@/features/admin/builder/block-id";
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
import { starterField } from "@/features/admin/builder/starter-field";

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
  for (const [index, block] of content.blocks.entries()) {
    const where = `Block ${String(index + 1)}`;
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
function styleChoice(block: PageBlock): {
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

/**
 * A lesson page's blocks, as the author builds them (decision 213).
 *
 * Each block is a card with its style, its fields, and the moves that apply
 * to it: up, down, duplicate, delete, and add a block below. The toolbar at
 * the end adds to the end. A page needs at least one block, so the last one
 * cannot be deleted.
 *
 * The whole page is edited as one draft and handed back on every change; the
 * lesson editor above holds it until Save.
 */
export function PageEditor({
  content,
  onChange,
}: {
  content: PageContent;
  onChange: (next: PageContent) => void;
}) {
  const [arrived, setArrived] = useState<string | null>(null);
  const blocks = content.blocks;

  function set(next: PageBlock[]) {
    onChange({ ...content, blocks: next });
  }

  function insert(at: number, kind: PageBlockKind) {
    const block = newBlock(kind, newId());
    set([...blocks.slice(0, at), block, ...blocks.slice(at)]);
    setArrived(block.id);
  }

  return (
    <div className="space-y-4">
      <ol className="space-y-4" aria-label="Blocks on this page">
        {blocks.map((block, index) => (
          <BlockCard
            key={block.id}
            block={block}
            index={index}
            total={blocks.length}
            justAdded={arrived === block.id}
            onChange={(next) => {
              set(blocks.map((item, at) => (at === index ? next : item)));
            }}
            onMove={(delta) => {
              const target = index + delta;
              if (target < 0 || target >= blocks.length) return;
              const next = [...blocks];
              const [moved] = next.splice(index, 1);
              if (moved) next.splice(target, 0, moved);
              set(next);
            }}
            onDuplicate={() => {
              // A copy with its own id, parsed so a nested question keeps
              // the shape it had.
              const copy = PageBlockSchema.parse({
                ...structuredClone(block),
                id: newId(),
              });
              set([...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)]);
              setArrived(copy.id);
            }}
            onRemove={() => {
              set(blocks.filter((_item, at) => at !== index));
            }}
            onAddBelow={(kind) => {
              insert(index + 1, kind);
            }}
          />
        ))}
      </ol>

      <div className="rounded-card border border-dashed border-border p-4">
        <p className="pb-3 text-sm font-medium">Add a block</p>
        <div className="flex flex-wrap gap-2">
          {BLOCK_KINDS.map(({ kind, label, icon: Icon }) => (
            <Button
              key={kind}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                insert(blocks.length, kind);
              }}
            >
              <Icon weight={ICON_WEIGHT} aria-hidden />
              {label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

function BlockCard({
  block,
  index,
  total,
  justAdded,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  onAddBelow,
}: {
  block: PageBlock;
  index: number;
  total: number;
  justAdded: boolean;
  onChange: (next: PageBlock) => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onAddBelow: (kind: PageBlockKind) => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const { label, icon: Icon } = KIND[block.kind];
  const style = styleChoice(block);
  const name = `Block ${String(index + 1)}, ${label}`;

  // A block just added is brought into view, so adding one at the bottom of a
  // long page does not leave it out of sight.
  useEffect(() => {
    if (justAdded) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [justAdded]);

  return (
    <li
      ref={ref}
      aria-label={name}
      className={cn(
        "rounded-card border bg-card",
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
              {BLOCK_KINDS.map(({ kind, label: kindLabel, icon: KindIcon }) => (
                <DropdownMenuItem
                  key={kind}
                  onSelect={() => {
                    onAddBelow(kind);
                  }}
                >
                  <KindIcon weight={ICON_WEIGHT} aria-hidden />
                  {kindLabel}
                </DropdownMenuItem>
              ))}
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
              total === 1 ? "A page needs at least one block" : `Delete ${name}`
            }
            title={total === 1 ? "A page needs at least one block" : undefined}
            disabled={total === 1}
            className="text-destructive hover:text-destructive"
            onClick={onRemove}
          >
            <Trash weight={ICON_WEIGHT} />
          </Button>
        </div>
      </div>

      <div className="p-4">
        <BlockFields block={block} idPrefix={`block-${block.id}`} onChange={onChange} />
      </div>
    </li>
  );
}

/** The fields that differ per kind of block. */
function BlockFields({
  block,
  idPrefix,
  onChange,
}: {
  block: PageBlock;
  idPrefix: string;
  onChange: (next: PageBlock) => void;
}) {
  switch (block.kind) {
    case "TEXT":
      return (
        <RichTextEditor
          label="Text"
          // Still the stand-in: shown empty, so typing replaces it. DECISIONS 238.
          content={block.html === TEXT_PLACEHOLDER_HTML ? "" : block.html}
          placeholder={
            block.html === TEXT_PLACEHOLDER_HTML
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
      return <VideoFields block={block} idPrefix={idPrefix} onChange={onChange} />;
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
            value={item}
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
                value={image.alt}
                className="mt-2"
                placeholder="Read aloud to anyone who cannot see it"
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

/** The shares the list offers by name; any other whole percentage is typed. */
const NAMED_SHARES = [50, 90, 100];

/** Where a share someone starts to type begins, coming from "nothing". */
const FIRST_TYPED_SHARE = 80;

/**
 * How much of a video or a recording has to be played, as the author picks it:
 * one of the named shares, or a percentage of their own. DECISIONS 269, 271.
 */
function RequiredField({
  id,
  verb,
  value,
  onChange,
}: {
  id: string;
  verb: "watched" | "listened to";
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  // Typing a percentage that happens to be a named one keeps the field open.
  const [typing, setTyping] = useState(value !== null && !NAMED_SHARES.includes(value));
  // What is in the box while it is being typed in, which can be half a number.
  const [draft, setDraft] = useState<string | null>(null);
  const own = value !== null && (typing || !NAMED_SHARES.includes(value));

  return (
    <div className="max-w-72">
      <Label htmlFor={id}>Before the lesson counts as done</Label>
      <Select
        value={value === null ? "none" : own ? "own" : String(value)}
        onValueChange={(next) => {
          setDraft(null);
          if (next === "none") {
            setTyping(false);
            onChange(null);
          } else if (next === "own") {
            setTyping(true);
            onChange(value ?? FIRST_TYPED_SHARE);
          } else {
            setTyping(false);
            onChange(Number(next));
          }
        }}
      >
        <SelectTrigger id={id} className="mt-2 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Nothing has to be {verb}</SelectItem>
          <SelectItem value="50">Half (50%) has to be {verb}</SelectItem>
          <SelectItem value="90">Nearly all (90%) has to be {verb}</SelectItem>
          <SelectItem value="100">All of it has to be {verb}</SelectItem>
          <SelectItem value="own">A percentage I choose</SelectItem>
        </SelectContent>
      </Select>
      {own ? (
        <div className="pt-3">
          <Label htmlFor={`${id}-percent`} className="text-xs text-muted-foreground">
            Percentage that has to be {verb}
          </Label>
          <div className="mt-1 flex items-center gap-2">
            <Input
              id={`${id}-percent`}
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              step={1}
              value={draft ?? String(value)}
              className="w-24"
              onChange={(event) => {
                setDraft(event.target.value);
                const typed = Number(event.target.value);
                if (Number.isInteger(typed) && typed >= 1 && typed <= 100) {
                  onChange(typed);
                }
              }}
              onBlur={() => {
                // Back to what was kept, if what is in the box was not a share.
                setDraft(null);
              }}
            />
            <span aria-hidden className="text-sm text-muted-foreground">
              %
            </span>
          </div>
        </div>
      ) : null}
      {/* What "has to be" now means for the learner. DECISIONS 269. */}
      <p className="pt-2 text-sm text-pretty text-muted-foreground">
        {value === null
          ? "Learners can skip anywhere in it."
          : `Learners can go back, but cannot skip ahead until they have ${verb} ${
              value === 100 ? "all" : `${String(value)}%`
            } of it.`}
      </p>
    </div>
  );
}

function VideoFields({
  block,
  idPrefix,
  onChange,
}: {
  block: VideoBlock;
  idPrefix: string;
  onChange: (next: VideoBlock) => void;
}) {
  return (
    <div className="space-y-5">
      <VideoContentEditor
        content={block}
        idPrefix={idPrefix}
        onChange={onChange}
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
      <RequiredField
        id={`${idPrefix}-required`}
        verb="watched"
        value={block.requiredPercent}
        onChange={(requiredPercent) => {
          onChange({ ...block, requiredPercent });
        }}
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
      <RequiredField
        id={`${idPrefix}-required`}
        verb="listened to"
        value={block.requiredPercent}
        onChange={(requiredPercent) => {
          onChange({ ...block, requiredPercent });
        }}
      />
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
  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor={`${idPrefix}-embed`}>Page URL</Label>
        <Input
          id={`${idPrefix}-embed`}
          value={block.embedUrl}
          className="mt-2"
          onChange={(event) => {
            onChange({ ...block, embedUrl: event.target.value });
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
