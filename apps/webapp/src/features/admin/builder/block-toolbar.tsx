"use client";

import { Fragment, useRef, type KeyboardEvent } from "react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@corelearn/ui/components/command";
import { KbdHint } from "@corelearn/ui/components/kbd-hint";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@corelearn/ui/components/tooltip";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

/** One button on the toolbar: a kind of block, or a type of quiz question. */
export type ToolbarItem<TId extends string> = {
  id: TId;
  label: string;
  icon: PhosphorIcon;
  hint: string;
  /** Items with the same group sit together, with a line between groups. */
  group?: string;
  keywords?: readonly string[];
};

/**
 * Every kind of block one click away, along the bottom of the page. COR-2
 * plan, section 3.
 *
 * Each button has its label under its icon, not only an icon, because icons
 * alone are what made the old Add menus hard to learn; the tooltip says what
 * learners get. It is one tab stop (`role="toolbar"`): the arrow keys move
 * along it, Home and End go to its ends. A long toolbar scrolls sideways on a
 * narrow screen rather than wrapping onto a second row.
 */
export function BlockToolbar<TId extends string>({
  items,
  label,
  onPick,
  slashHint = true,
  className,
}: {
  items: readonly ToolbarItem<TId>[];
  /** What the toolbar is for, e.g. "Add a block". */
  label: string;
  onPick: (id: TId) => void;
  /** Shows "/ to search", for the page, where typing / opens the same list. */
  slashHint?: boolean;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = refs.current.filter((button) => button !== null);
    const at = buttons.findIndex((button) => button === document.activeElement);
    if (at === -1) return;
    const target =
      event.key === "ArrowRight"
        ? (at + 1) % buttons.length
        : event.key === "ArrowLeft"
          ? (at - 1 + buttons.length) % buttons.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? buttons.length - 1
              : null;
    if (target === null) return;
    event.preventDefault();
    for (const [index, button] of buttons.entries()) {
      button.tabIndex = index === target ? 0 : -1;
    }
    buttons[target]?.focus();
    buttons[target]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  return (
    <TooltipProvider delayDuration={400}>
      <div
        role="toolbar"
        aria-label={label}
        aria-orientation="horizontal"
        onKeyDown={onKeyDown}
        className={cn(
          "flex items-stretch gap-0.5 overflow-x-auto rounded-card border border-border bg-card p-1 shadow-raised [scrollbar-width:thin]",
          className,
        )}
      >
        {items.map((item, index) => {
          const Icon = item.icon;
          const newGroup = index > 0 && items[index - 1]?.group !== item.group;
          return (
            <Fragment key={item.id}>
              {newGroup ? (
                <span aria-hidden className="mx-1 my-2 w-px shrink-0 bg-border" />
              ) : null}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    ref={(node) => {
                      refs.current[index] = node;
                    }}
                    type="button"
                    tabIndex={index === 0 ? 0 : -1}
                    onClick={() => {
                      onPick(item.id);
                    }}
                    className="flex min-w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-control px-1.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <Icon size={20} weight={ICON_WEIGHT} aria-hidden />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-60">
                  {item.hint}
                </TooltipContent>
              </Tooltip>
            </Fragment>
          );
        })}
        {slashHint ? (
          <span className="ml-auto hidden shrink-0 items-center gap-1.5 self-center px-3 text-xs text-muted-foreground lg:inline-flex">
            <KbdHint keys={["/"]} size="sm" /> to search
          </span>
        ) : null}
      </div>
    </TooltipProvider>
  );
}

/**
 * The same list as the toolbar, searched: what typing / on an empty line
 * opens. Built on the command primitives rather than CommandMenu, which also
 * binds Ctrl+K for the app-wide palette.
 */
export function BlockSearch<TId extends string>({
  open,
  onOpenChange,
  items,
  groupNames,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: readonly ToolbarItem<TId>[];
  groupNames?: Record<string, string>;
  onPick: (id: TId) => void;
}) {
  const groups = [...new Set(items.map((item) => item.group ?? ""))];
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a block"
      description="Type to find a kind of block, then press Enter."
    >
      <CommandInput placeholder="Add a block: type to search…" />
      <CommandList>
        <CommandEmpty>Nothing by that name. Try &ldquo;video&rdquo; or &ldquo;list&rdquo;.</CommandEmpty>
        {groups.map((group) => (
          <CommandGroup key={group} heading={groupNames?.[group] ?? group}>
            {items
              .filter((item) => (item.group ?? "") === group)
              .map((item) => {
                const Icon = item.icon;
                return (
                  <CommandItem
                    key={item.id}
                    value={`${item.label} ${(item.keywords ?? []).join(" ")}`}
                    onSelect={() => {
                      onOpenChange(false);
                      onPick(item.id);
                    }}
                  >
                    <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
                    <span className="flex flex-col">
                      <span className="font-medium">{item.label}</span>
                      <span className="text-xs text-muted-foreground">{item.hint}</span>
                    </span>
                  </CommandItem>
                );
              })}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
