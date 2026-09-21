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
