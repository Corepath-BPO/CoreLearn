"use client";

import { useSyncExternalStore } from "react";

/** The CSSOM never notifies us, so there is nothing to subscribe to. */
const subscribe = () => () => undefined;

/**
 * Reads a token's resolved value straight off the document, so the kitchen
 * sink can never show a value that has drifted from theme.css.
 *
 * The stylesheet is an external system rather than React state, so this reads
 * it through useSyncExternalStore: the server renders a placeholder and the
 * client renders the live value, with no effect and no cascading render.
 */
export function TokenReadout({ name }: { name: string }) {
  const value = useSyncExternalStore(
    subscribe,
    () => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim(),
    () => "",
  );

  return <span className="font-mono text-xs uppercase tabular-nums">{value || "—"}</span>;
}
