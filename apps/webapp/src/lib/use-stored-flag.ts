"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A boolean UI preference that survives reloads.
 *
 * Read through useSyncExternalStore rather than an effect: reading storage in
 * an effect and calling setState causes a cascading render, and reading it in
 * a useState initialiser causes a hydration mismatch, because the server has
 * no storage to read. The server snapshot is the default, and the client
 * corrects it during hydration — which is exactly what this hook is for.
 */

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changing the preference should move this one too.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

export function useStoredFlag(
  key: string,
  defaultValue = false,
): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => defaultValue,
  );

  const setValue = useCallback(
    (next: boolean) => {
      try {
        window.localStorage.setItem(key, String(next));
      } catch {
        // The preference just will not persist.
      }
      emit();
    },
    [key],
  );

  return [value, setValue];
}
