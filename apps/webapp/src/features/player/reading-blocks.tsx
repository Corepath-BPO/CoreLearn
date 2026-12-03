"use client";

import { Info, Lightbulb } from "@phosphor-icons/react/dist/ssr";

import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { Html } from "@/features/player/page-html";
import { shapesOf, type TermItem } from "@/features/player/text-shapes";

/**
 * How a lesson's text is set: prose, with the lists that read as cards drawn
 * as cards. DECISIONS 274.
 */

/** Authored in the course builder and cleaned by the API, not user-submitted. */
function Inline({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

/**
 * A bold term and what it is, as a card each. `asHtml` is false for a List
 * block's plain items, which are text and must not be read as markup.
 */
export function TermCards({ items, asHtml }: { items: TermItem[]; asHtml: boolean }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17.5rem),1fr))] gap-4">
      {items.map((item, index) => (
        <li
          key={`${String(index)}-${item.term}`}
          className="flex flex-col gap-3.5 rounded-hero border border-border bg-card p-5.5"
        >
          <span
            aria-hidden
            className="flex size-11 items-center justify-center rounded-xl bg-primary-soft font-display text-[17px] font-bold text-primary-strong tabular-nums"
          >
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="flex flex-col gap-1">
            {asHtml ? (
              <Inline
                html={item.term}
                className="font-display text-xl leading-tight font-semibold [&_strong]:font-semibold"
              />
            ) : (
              <strong className="font-display text-xl leading-tight font-semibold">
                {item.term}
              </strong>
            )}
            {asHtml ? (
              <Inline
                html={item.text}
                className="text-[17px] leading-relaxed text-foreground/80"
              />
            ) : (
              <span className="text-[17px] leading-relaxed text-foreground/80">
                {item.text}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Numbered steps as a row of cards, joined by a line. A bold word in a step
 * is nearly always the name of something on screen, so it is set like one.
 */
export function StepCards({ items, asHtml }: { items: string[]; asHtml: boolean }) {
  return (
    <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16.25rem),1fr))] gap-4">
      {items.map((item, index) => (
        <li
          key={`${String(index)}-${item}`}
          className="flex flex-col gap-4 rounded-hero border border-border bg-card p-6"
        >
          <span className="flex items-center gap-3" aria-hidden>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary font-display text-[22px] font-bold text-primary-foreground tabular-nums">
              {index + 1}
            </span>
            <span
              className={cn(
                "h-0.5 flex-1",
                index < items.length - 1 ? "bg-border" : "bg-transparent",
              )}
            />
          </span>
          <span className="sr-only">Step {index + 1}: </span>
          {asHtml ? (
            <Inline
              html={item}
              className="text-lg leading-relaxed sm:text-[19px] [&_strong]:rounded-md [&_strong]:border [&_strong]:border-input/60 [&_strong]:bg-muted [&_strong]:px-2 [&_strong]:py-0.5 [&_strong]:font-semibold [&_strong]:whitespace-nowrap"
            />
          ) : (
            <span className="text-lg leading-relaxed sm:text-[19px]">{item}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** A text block's prose, with its term and step lists drawn as cards. */
export function ShapedText({ html, className }: { html: string; className?: string }) {
  const shapes = shapesOf(html);
  return (
    <div className="flex flex-col gap-8">
      {shapes.map((shape, index) => {
        const key = `${shape.kind}-${String(index)}`;
        switch (shape.kind) {
          case "html":
            return <Html key={key} html={shape.html} className={className} />;
          case "terms":
            return <TermCards key={key} items={shape.items} asHtml />;
          case "steps":
            return <StepCards key={key} items={shape.items} asHtml />;
        }
      })}
    </div>
  );
}

/**
 * A note or a tip, set off from the text: a note is something to know ("Good
 * to know"), a tip something to do.
 */
export function Callout({ tone, html }: { tone: "NOTE" | "TIP"; html: string }) {
  const note = tone === "NOTE";
  const Icon = note ? Info : Lightbulb;
  return (
    <aside
      aria-label={note ? "Good to know" : "Tip"}
      className={cn(
        "flex items-start gap-4 rounded-hero border p-5.5 sm:px-6",
        note
          ? "border-info-foreground/25 bg-info-soft"
          : "border-primary/30 bg-primary-soft",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl",
          note
            ? "bg-info-foreground/15 text-info-foreground"
            : "bg-primary/15 text-primary-strong",
        )}
      >
        <Icon size={22} weight={ICON_WEIGHT} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <strong
          className={cn("text-sm", note ? "text-info-foreground" : "text-primary-strong")}
        >
          {note ? "Good to know" : "Tip"}
        </strong>
        <Html html={html} className="text-lg sm:text-[19px]" />
      </span>
    </aside>
  );
}
