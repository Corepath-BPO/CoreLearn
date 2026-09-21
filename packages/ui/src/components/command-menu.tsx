"use client";

import { useEffect, useState, type ReactNode } from "react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@corelearn/ui/components/command";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

export type CommandMenuItem = {
  readonly id: string;
  readonly label: string;
  /** Extra words that should match, e.g. a course category. */
  readonly keywords?: readonly string[];
  readonly shortcut?: string;
  readonly icon?: PhosphorIcon;
  readonly onSelect: () => void;
};

export type CommandMenuGroup = {
  readonly heading: string;
  readonly items: readonly CommandMenuItem[];
};

export type CommandMenuProps = {
  groups: readonly CommandMenuGroup[];
  placeholder?: string;
  /** Controlled open state. Omit to let the component own it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  emptyMessage?: ReactNode;
};

/**
 * The Cmd/Ctrl+K palette.
 *
 * Navigation in both shells; admins additionally get actions. The binding is
 * registered here rather than in each app so the shortcut cannot drift, and it
 * deliberately ignores repeat events so holding the keys does not thrash the
 * dialog open and closed.
 */
export function CommandMenu({
  groups,
  placeholder = "Search or jump to…",
  open: controlledOpen,
  onOpenChange,
  emptyMessage = "Nothing matched. Try a course name or a person.",
}: CommandMenuProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  function setOpen(next: boolean) {
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "k" || event.repeat) return;
      if (!event.metaKey && !event.ctrlKey) return;
      event.preventDefault();
      setOpen(!open);
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setOpen is stable enough; re-binding on every render would churn the listener.
  }, [open, isControlled]);

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Command menu"
      description={placeholder}
    >
      <CommandInput placeholder={placeholder} />
      <CommandList>
        <CommandEmpty>{emptyMessage}</CommandEmpty>
        {groups.map((group, index) => (
          <div key={group.heading}>
            {index > 0 ? <CommandSeparator /> : null}
            <CommandGroup heading={group.heading}>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <CommandItem
                    key={item.id}
                    value={`${item.label} ${(item.keywords ?? []).join(" ")}`}
                    onSelect={() => {
                      setOpen(false);
                      item.onSelect();
                    }}
                  >
                    {Icon ? <Icon size={16} weight={ICON_WEIGHT} aria-hidden /> : null}
                    <span>{item.label}</span>
                    {item.shortcut ? (
                      <CommandShortcut>{item.shortcut}</CommandShortcut>
                    ) : null}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </div>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
