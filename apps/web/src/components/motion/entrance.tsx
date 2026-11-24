import type { CSSProperties, ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";

/*
 * Above-the-fold entrances, in CSS rather than Motion (`.word-rise` and
 * `.fade-up` in globals.css). They start on first paint instead of waiting for
 * hydration, so the biggest text on the page never sits blank while the
 * JavaScript arrives. Everything below the fold uses Motion, which has loaded
 * by the time anyone scrolls there.
 */

function delayStyle(seconds: number): CSSProperties {
  return { "--delay": `${seconds.toFixed(2)}s` } as CSSProperties;
}

/**
 * A headline whose words rise out of their own masks, one after another.
 *
 * `lines` sets the break, so it falls where the sense does rather than
 * wherever the viewport puts it. Screen readers get the sentence once, whole;
 * the animated words are hidden from them.
 */
export function SplitHeadline({
  lines,
  id,
  className,
  accentLine,
  delay = 0.1,
}: {
  lines: readonly string[];
  id?: string;
  className?: string;
  /** A line to set in the brand green. */
  accentLine?: number;
  delay?: number;
}) {
  let index = 0;

  return (
    <h1 id={id} className={className}>
      <span className="sr-only">{lines.join(" ")}</span>
      <span aria-hidden>
        {lines.map((line, lineIndex) => (
          <span
            key={line}
            className={cn("block", lineIndex === accentLine && "text-primary")}
          >
            {line.split(" ").map((word, position) => {
              const order = index++;
              return (
                <span key={`${word}-${String(position)}`}>
                  {position > 0 ? " " : null}
                  <span className="inline-block overflow-hidden pb-[0.12em] align-top">
                    <span className="word-rise" style={delayStyle(delay + order * 0.06)}>
                      {word}
                    </span>
                  </span>
                </span>
              );
            })}
          </span>
        ))}
      </span>
    </h1>
  );
}

/** Fade and rise for an above-the-fold block. */
export function FadeUp({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <div className={cn("fade-up", className)} style={delayStyle(delay)}>
      {children}
    </div>
  );
}
