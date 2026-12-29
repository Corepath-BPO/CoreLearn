"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { KbdHint } from "@corelearn/ui/components/kbd-hint";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";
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
  /**
   * The on/off switch for the single-key shortcuts.
   *
   * WCAG 2.2 SC 2.1.4 requires single-character shortcuts to be switchable
   * off, remappable, or active only while a component has focus. These are
   * bound at the document level, so the first is the one that applies — and
   * the switch belongs on the sheet that lists them, which is where somebody
   * bothered by them will already be looking.
   */
  enabled?: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  className?: string;
};

/** The shortcuts the lesson player binds. Opened with `?`. */
export const PLAYER_SHORTCUTS: readonly ShortcutGroup[] = [
  {
    title: "Moving around",
    shortcuts: [
      { keys: ["J"], description: "Previous part or lesson" },
      { keys: ["K"], description: "Next part or lesson" },
    ],
  },
  {
    title: "Playback",
    shortcuts: [
      { keys: ["Space"], description: "Play or pause" },
      { keys: ["ArrowLeft"], description: "Back 10 seconds" },
      { keys: ["ArrowRight"], description: "Forward 10 seconds" },
      { keys: ["F"], description: "Video full screen, on or off" },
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
  enabled,
  onEnabledChange,
  className,
}: ShortcutSheetProps) {
  const switchable = enabled !== undefined && onEnabledChange !== undefined;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("sm:max-w-lg", className)}>
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            {switchable && !enabled
              ? "These are switched off. Turn them back on below."
              : "Everything here works unless you are typing."}
          </DialogDescription>
        </DialogHeader>

        {switchable ? (
          <SettingToggle
            id="shortcuts-enabled"
            label="Keyboard shortcuts"
            description="Single letters like J and K can get in the way of a screen reader or a speech input tool. Turning them off leaves Space, Escape and Tab alone."
            checked={enabled}
            onChange={onEnabledChange}
            className="rounded-card border border-border px-4"
          />
        ) : null}

        <div
          className={cn("space-y-6", switchable && !enabled && "opacity-60")}
          aria-hidden={switchable && !enabled ? true : undefined}
        >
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
