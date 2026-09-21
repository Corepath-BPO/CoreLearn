"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { KbdHint } from "@corelearn/ui/components/kbd-hint";
import { cn } from "@corelearn/ui/lib/utils";

export type ShortcutGroup = {
  readonly title: string;
  readonly shortcuts: readonly {
    readonly keys: readonly string[];
    readonly description: string;
  }[];
};

export type ShortcutSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly ShortcutGroup[];
  className?: string;
};

/** The shortcuts the lesson player binds. Opened with `?`. */
export const PLAYER_SHORTCUTS: readonly ShortcutGroup[] = [
  {
    title: "Moving around",
    shortcuts: [
      { keys: ["J"], description: "Previous unit" },
      { keys: ["K"], description: "Next unit" },
      { keys: ["F"], description: "Toggle focus mode" },
    ],
  },
  {
    title: "Playback",
    shortcuts: [
      { keys: ["Space"], description: "Play or pause" },
      { keys: ["ArrowLeft"], description: "Back 10 seconds" },
      { keys: ["ArrowRight"], description: "Forward 10 seconds" },
    ],
  },
  {
    title: "Notes",
    shortcuts: [
      { keys: ["N"], description: "New note at the current time" },
      { keys: ["?"], description: "Show this list" },
    ],
  },
];

/**
 * The shortcut reference, opened with `?`.
 *
 * A description list rather than a table: it reads correctly in a screen
 * reader as key/meaning pairs, and it reflows to one column on a phone
 * without the column headers losing their meaning.
 */
export function ShortcutSheet({
  open,
  onOpenChange,
  groups,
  className,
}: ShortcutSheetProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("sm:max-w-lg", className)}>
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Everything here works whenever the player has focus.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.title}>
              <h3 className="text-sm font-medium text-muted-foreground">{group.title}</h3>
              <dl className="mt-2 space-y-1.5">
                {group.shortcuts.map((shortcut) => (
                  <div
                    key={shortcut.description}
                    className="flex items-center justify-between gap-4 rounded-control px-2 py-1.5 odd:bg-muted/50"
                  >
                    <dt className="text-sm">{shortcut.description}</dt>
                    <dd className="shrink-0">
                      <KbdHint keys={shortcut.keys} size="sm" />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
