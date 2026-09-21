"use client";

import { useEffect } from "react";

export type PlayerShortcutHandlers = {
  onPrevious: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onNewNote: () => void;
  onToggleFocus: () => void;
  onShowShortcuts: () => void;
};

/**
 * The player's keyboard shortcuts.
 *
 * Everything here is a single unmodified key, which means the handler has to
 * get out of the way whenever someone is typing — otherwise writing the letter
 * "n" in a note would open another note, and "f" would toggle focus mode
 * mid-sentence. Anything with a modifier is left alone so the browser's own
 * shortcuts keep working.
 */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * Anything the browser already does something with when you press Space.
 *
 * Space activates a focused button, ticks a checkbox, and picks up a dnd-kit
 * drag handle. Claiming it at the document level took all of that away: with
 * the player mounted, Space on a focused button did nothing at all, which made
 * the quiz's drag-to-reorder question unusable by keyboard. Play/pause only
 * wins when the focus is not already somewhere that wants the key.
 */
const ACTIVATES_ON_SPACE =
  'a[href], button, input, select, textarea, summary, [contenteditable], [role="button"], [role="checkbox"], [role="radio"], [role="switch"], [role="menuitem"], [role="option"], [role="tab"]';

function ownsSpace(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.closest(ACTIVATES_ON_SPACE) !== null;
}

export function usePlayerShortcuts(handlers: PlayerShortcutHandlers, enabled = true) {
  const { onPrevious, onNext, onTogglePlay, onNewNote, onToggleFocus, onShowShortcuts } =
    handlers;

  useEffect(() => {
    if (!enabled) return;

    function onKeyDown(event: KeyboardEvent) {
      if (isTyping(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      switch (event.key) {
        case "j":
        case "J":
          event.preventDefault();
          onPrevious();
          break;
        case "k":
        case "K":
          event.preventDefault();
          onNext();
          break;
        case " ":
          if (ownsSpace(event.target)) return;
          event.preventDefault();
          onTogglePlay();
          break;
        case "n":
        case "N":
          event.preventDefault();
          onNewNote();
          break;
        case "f":
        case "F":
          event.preventDefault();
          onToggleFocus();
          break;
        case "?":
          event.preventDefault();
          onShowShortcuts();
          break;
        default:
          break;
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [
    enabled,
    onNewNote,
    onNext,
    onPrevious,
    onShowShortcuts,
    onToggleFocus,
    onTogglePlay,
  ]);
}
