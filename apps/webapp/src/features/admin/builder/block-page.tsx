"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CaretCircleDown,
  Copy,
  Trash,
} from "@phosphor-icons/react/dist/ssr";

import {
  PageBlockSchema,
  TEXT_PLACEHOLDER_HTML,
  newBlock,
  type PageBlock,
  type PageBlockKind,
  type PageContent,
} from "@corelearn/contracts";
import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@corelearn/ui/components/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { newId } from "@/features/admin/builder/block-id";
import {
  BLOCK_ENTRY,
  BLOCK_GROUP_NAMES,
  BLOCK_TOOLBAR,
} from "@/features/admin/builder/block-kinds";
import { BlockSearch } from "@/features/admin/builder/block-toolbar";
import { BlockBar, BlockFields, styleChoice } from "@/features/admin/builder/page-editor";
import { WatchShare, type Media } from "@/features/admin/builder/watch-share";

/**
 * The watch share in learners' terms. "Next opens at 90% watched" left a new
 * author asking what Next was (owner's prototype run, 29 Dec): the rule is
 * about the learner, so it says so.
 */
function goOnLabel(value: number | null, media: Media): string {
  const verb = media === "video" ? "watch" : "listen to";
  if (value === null) return "Learners can skip ahead";
  if (value === 100) return `Learners ${verb} all of it to go on`;
  return `Learners ${verb} ${String(value)}% to go on`;
}

/** Whether a text block's HTML is nothing but a typed "/". */
function isSlash(html: string): boolean {
  return html.replace(/<[^>]*>/g, "").trim() === "/";
}

/**
 * Whether a text block holds nothing anybody typed: still the stand-in, or
 * emptied. Stricter than `isPlaceholderBlock`, which also counts typing after
 * the stand-in, because this one decides whether the block can be replaced.
 */
function isUntouchedText(html: string): boolean {
  return html === TEXT_PLACEHOLDER_HTML || html.replace(/<[^>]*>/g, "").trim() === "";
}

/** Whether focus is somewhere typing goes, where "/" is just a character. */
function typingInto(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

/**
 * A lesson as one page of blocks, top to bottom, the way learners get it.
 * COR-2 plan, section 3 (screen 2). DECISIONS 280.
 *
 * There are no parts and no cards. Each block sits on the page; the one being
 * worked on is outlined, with a small menu to move it, copy it or delete it,
 * and its own settings beside them (a video's watch share). A Continue block
 * is a visible "New screen" line, where learners press Continue.
 *
 * Adding is one click on PR 67's block bar (DECISIONS 304), pinned to the
 * bottom of the window, which adds at the end; or "/" on an empty line (or
 * anywhere that is not a field) to search the same blocks, which adds after
 * the one being worked on. Either way the new block takes the cursor.
 *
 * Every change is the page's blocks, so nothing new is stored, and opening a
 * lesson never changes it: a block is only written back when it is edited.
 */
export function BlockPage({
  content,
  onChange,
  toolbarClassName,
}: {
  content: PageContent;
  onChange: (next: PageContent) => void;
  /** Where the toolbar sits; the shell pins it to the bottom of the window. */
  toolbarClassName?: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  // The block just added: it takes the cursor and is brought into view.
  const [arrived, setArrived] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  // The text block a "/" was typed into, which the pick replaces.
  const slashFrom = useRef<string | null>(null);
  const blocks = content.blocks;

  function setBlocks(next: PageBlock[], arrive?: string) {
    onChange({ ...content, blocks: next });
    if (arrive !== undefined) {
      setArrived(arrive);
      setSelected(arrive);
    }
  }

  /**
   * A new block. From the "/" search it goes after the block being worked on;
   * from the bar it goes at the end, as the bar says it does (DECISIONS 304).
   */
  function insert(kind: PageBlockKind, where: "here" | "end" = "here") {
    const block = newBlock(kind, newId());
    const replacing = slashFrom.current;
    slashFrom.current = null;
    if (replacing !== null) {
      setBlocks(
        blocks.map((item) => (item.id === replacing ? block : item)),
        block.id,
      );
      return;
    }
    const at = where === "end" ? -1 : blocks.findIndex((item) => item.id === selected);
    // An empty line where the block would go becomes the block, as in a
    // document: a new lesson's first click on Video is a video, not a video
    // under an empty paragraph.
    const target = blocks[at === -1 ? blocks.length - 1 : at];
    if (target?.kind === "TEXT" && isUntouchedText(target.html) && kind !== "TEXT") {
      setBlocks(
        blocks.map((item) => (item.id === target.id ? block : item)),
        block.id,
      );
      return;
    }
    const after = at === -1 ? blocks.length : at + 1;
    setBlocks([...blocks.slice(0, after), block, ...blocks.slice(after)], block.id);
  }

  // "/" anywhere on the page that is not a field opens the search. Listened
  // for on the document, so it also works with nothing focused yet.
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (typingInto(event.target)) return;
      const inPage =
        event.target === document.body ||
        (event.target instanceof Node && pageRef.current?.contains(event.target));
      if (!inPage) return;
      event.preventDefault();
      setSearching(true);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <div ref={pageRef} className="flex flex-1 flex-col gap-6">
      <ol
        aria-label="Blocks on this page"
        className="mx-auto flex w-full max-w-3xl flex-col gap-4"
      >
        {blocks.map((block, index) =>
          block.kind === "CONTINUE" ? (
            <NewScreenLine
              key={block.id}
              label={block.label}
              first={index === 0}
              onLabel={(label) => {
                setBlocks(
                  blocks.map((item) =>
                    item.id === block.id
                      ? { ...block, label: label || "Continue" }
                      : item,
                  ),
                );
              }}
              onJoin={() => {
                setBlocks(blocks.filter((item) => item.id !== block.id));
              }}
            />
          ) : (
            <BlockRow
              key={block.id}
              block={block}
              index={index}
              total={blocks.length}
              selected={selected === block.id}
              arrived={arrived === block.id}
              onSelect={() => {
                setSelected(block.id);
              }}
              onChange={(next) => {
                if (next.kind === "TEXT" && isSlash(next.html)) {
                  // "/" on an empty line: search, and the pick takes its place.
                  slashFrom.current = next.id;
                  setSearching(true);
                  return;
                }
                setBlocks(blocks.map((item) => (item.id === next.id ? next : item)));
              }}
              onMove={(delta) => {
                const target = index + delta;
                if (target < 0 || target >= blocks.length) return;
                const next = [...blocks];
                const [moved] = next.splice(index, 1);
                if (moved) next.splice(target, 0, moved);
                setBlocks(next);
              }}
              onDuplicate={() => {
                const copy = PageBlockSchema.parse({
                  ...structuredClone(block),
                  id: newId(),
                });
                setBlocks(
                  [...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)],
                  copy.id,
                );
              }}
              onRemove={() => {
                const rest = blocks.filter((item) => item.id !== block.id);
                // A page always has something to write in.
                if (rest.every((item) => item.kind === "CONTINUE")) {
                  const fresh = newBlock("TEXT", newId());
                  setBlocks([fresh], fresh.id);
                  return;
                }
                setBlocks(rest);
                setSelected(null);
              }}
            />
          ),
        )}
      </ol>

      {/*
        The lesson editor's own bar and dock (DECISIONS 311): the full width of
        the lesson, flush with the bottom of the window. Its spacing and shape
        are the bar's; the shell only says where it is pinned.
      */}
      <div data-slot="block-dock" className={cn("w-full", toolbarClassName)}>
        <BlockBar
          onAdd={(kind) => {
            insert(kind, "end");
          }}
        />
      </div>

      <BlockSearch
        open={searching}
        onOpenChange={(open) => {
          setSearching(open);
          if (!open && slashFrom.current !== null) {
            // Closed without a pick: the "/" goes, the empty line stays.
            const id = slashFrom.current;
            slashFrom.current = null;
            setBlocks(
              blocks.map((item) =>
                item.id === id && item.kind === "TEXT"
                  ? { ...item, html: TEXT_PLACEHOLDER_HTML }
                  : item,
              ),
            );
          }
        }}
        items={BLOCK_TOOLBAR.map((entry) => ({
          id: entry.kind,
          label: entry.label,
          icon: entry.icon,
          hint: entry.hint,
          group: entry.group,
          keywords: entry.keywords,
        }))}
        groupNames={BLOCK_GROUP_NAMES}
        onPick={(kind) => {
          insert(kind);
        }}
      />
    </div>
  );
}

/**
 * A Continue block, as what it does: a line across the page where learners
 * get a new screen. It replaces "Split here" and "Same screen" (DECISIONS 280).
 */
function NewScreenLine({
  label,
  first,
  onLabel,
  onJoin,
}: {
  label: string;
  first: boolean;
  onLabel: (label: string) => void;
  onJoin: () => void;
}) {
  return (
    <li>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="group flex w-full items-center gap-3 rounded-control py-2 text-sm font-medium text-primary-strong transition-colors duration-150 hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span
              aria-hidden
              className="h-0 flex-1 border-t-2 border-dashed border-primary/50"
            />
            <CaretCircleDown size={16} weight={ICON_WEIGHT} aria-hidden />
            New screen
            <span className="font-normal text-muted-foreground">
              · learners press &ldquo;{label}&rdquo;
            </span>
            <span
              aria-hidden
              className="h-0 flex-1 border-t-2 border-dashed border-primary/50"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="center" className="w-80 space-y-3">
          <p className="text-sm text-pretty text-muted-foreground">
            Everything below this line is on a new screen. Learners see it after they
            press the button.
          </p>
          <div>
            <Label htmlFor="new-screen-label">Button</Label>
            <Input
              id="new-screen-label"
              defaultValue={label}
              className="mt-2"
              onChange={(event) => {
                onLabel(event.target.value);
              }}
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onJoin}>
            {first ? "Remove the new screen" : "Join with the screen before"}
          </Button>
        </PopoverContent>
      </Popover>
    </li>
  );
}

function BlockRow({
  block,
  index,
  total,
  selected,
  arrived,
  onSelect,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}: {
  block: PageBlock;
  index: number;
  total: number;
  selected: boolean;
  arrived: boolean;
  onSelect: () => void;
  onChange: (next: PageBlock) => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const entry = BLOCK_ENTRY[block.kind];
  const Icon = entry.icon;
  const style = styleChoice(block);
  const name = `Block ${String(index + 1)}, ${entry.label}`;
  const timed = block.kind === "VIDEO" || block.kind === "AUDIO" ? block : null;
  // Text needs no name over it; everything else says what it is.
  const labelled = block.kind !== "TEXT";

  useEffect(() => {
    if (arrived) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [arrived]);

  return (
    <li
      ref={ref}
      aria-label={name}
      onFocusCapture={onSelect}
      onPointerDown={onSelect}
      className={cn(
        "group/block relative -mx-3 scroll-mt-24 scroll-mb-40 rounded-card px-3 py-2 transition-colors duration-150",
        selected
          ? "bg-muted/40 ring-1 ring-border"
          : "hover:bg-muted/30 hover:ring-1 hover:ring-border/60",
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-2",
          labelled
            ? "pb-2"
            : "justify-end pb-1 xl:absolute xl:top-1 xl:left-full xl:ml-3 xl:pb-0",
          !labelled && !selected && "hidden",
        )}
      >
        {labelled ? (
          <span className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
            {entry.label}
          </span>
        ) : null}
        {timed ? (
          <WatchShare
            id={`share-${timed.id}`}
            media={timed.kind === "VIDEO" ? "video" : "recording"}
            value={timed.requiredPercent}
            labelOf={goOnLabel}
            onChange={(requiredPercent) => {
              onChange({ ...timed, requiredPercent });
            }}
          />
        ) : null}
        <div
          className={cn(
            "flex items-center gap-0.5 rounded-control",
            labelled
              ? "ml-auto"
              : "border border-border bg-card shadow-raised xl:flex-col",
            labelled && !selected && "invisible group-hover/block:visible",
          )}
        >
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
                className="h-8 w-auto border-0 shadow-none"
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
            aria-label={`Delete ${name}`}
            className="text-destructive hover:text-destructive"
            onClick={onRemove}
          >
            <Trash weight={ICON_WEIGHT} />
          </Button>
        </div>
      </div>

      <BlockFields
        block={block}
        idPrefix={`block-${block.id}`}
        onChange={onChange}
        onPage
        focusOnMount={arrived}
      />
    </li>
  );
}
