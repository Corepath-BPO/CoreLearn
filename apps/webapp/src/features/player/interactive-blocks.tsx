"use client";

import { useId, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowRight,
  CaretLeft,
  CaretRight,
} from "@phosphor-icons/react/dist/ssr";
import type {
  ChartBlock,
  FlashcardsBlock,
  LabelledGraphicBlock,
  PageImage,
  ProcessBlock,
  TabsBlock,
} from "@corelearn/contracts";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@corelearn/ui/components/accordion";
import { Button } from "@corelearn/ui/components/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@corelearn/ui/components/tabs";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { Html } from "@/features/player/page-html";

/*
 * The interactive blocks on a lesson page (decision 214). Each is something a
 * learner does — turns a card, opens a tab, steps through, points at a part
 * of a picture — and none of it is recorded, so nothing here talks to the
 * server or holds up finishing the page.
 */

function Picture({ image, className }: { image: PageImage; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served by the API rather than next/image
    <img
      src={image.url}
      alt={image.alt}
      loading="lazy"
      className={cn("rounded-control border border-border object-cover", className)}
    />
  );
}

type Card = FlashcardsBlock["cards"][number];

/**
 * One flashcard. A real button that says which side is showing, so turning it
 * over is the same with a mouse, a keyboard and a screen reader. The turn is
 * a flip only for those who have not asked for less motion.
 */
function Flashcard({
  card,
  number,
  className,
}: {
  card: Card;
  number: number;
  className?: string;
}) {
  const [turned, setTurned] = useState(false);
  const side = turned ? card.back : card.front;

  return (
    <button
      type="button"
      aria-pressed={turned}
      aria-label={`Card ${String(number)}, ${turned ? "back" : "front"}: ${side.text}. Press to turn it over.`}
      onClick={() => {
        setTurned((current) => !current);
      }}
      className={cn(
        "group flex min-h-48 w-full flex-col items-center justify-center gap-3 rounded-card border p-6 text-center transition-[background-color,border-color,transform] duration-300 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none motion-safe:active:scale-[0.98]",
        turned
          ? "border-primary bg-primary-soft text-primary-soft-foreground"
          : "border-border bg-card hover:border-input",
        className,
      )}
    >
      {side.image ? <Picture image={side.image} className="max-h-36 w-auto" /> : null}
      <span className="text-lg text-pretty">{side.text}</span>
      <span aria-hidden className="text-xs text-muted-foreground">
        {turned ? "Back · press to turn back" : "Press to turn over"}
      </span>
    </button>
  );
}

export function FlashcardsView({ block }: { block: FlashcardsBlock }) {
  const [shown, setShown] = useState(0);

  if (block.layout === "GRID") {
    return (
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Flashcards">
        {block.cards.map((card, index) => (
          <li key={card.id}>
            <Flashcard card={card} number={index + 1} className="h-full" />
          </li>
        ))}
      </ul>
    );
  }

  const card = block.cards[shown] ?? block.cards[0];
  if (!card) return null;

  return (
    <div className="mx-auto max-w-md space-y-3" role="group" aria-label="Flashcards">
      {/* Keyed on the card, so moving on shows the next one's front. */}
      <Flashcard key={card.id} card={card} number={shown + 1} />
      <div className="flex items-center justify-center gap-3">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Previous card"
          disabled={shown === 0}
          onClick={() => {
            setShown((current) => Math.max(0, current - 1));
          }}
        >
          <CaretLeft weight={ICON_WEIGHT} />
        </Button>
        <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          Card {shown + 1} of {block.cards.length}
        </p>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Next card"
          disabled={shown === block.cards.length - 1}
          onClick={() => {
            setShown((current) => Math.min(block.cards.length - 1, current + 1));
          }}
        >
          <CaretRight weight={ICON_WEIGHT} />
        </Button>
      </div>
    </div>
  );
}

function TabBody({ item }: { item: TabsBlock["items"][number] }) {
  return (
    <div className={cn("gap-6", item.image && "grid md:grid-cols-[minmax(0,1fr)_16rem]")}>
      <Html html={item.html} />
      {item.image ? <Picture image={item.image} className="w-full" /> : null}
    </div>
  );
}

export function TabsView({ block }: { block: TabsBlock }) {
  const [first] = block.items;
  if (!first) return null;

  if (block.layout === "ACCORDION") {
    return (
      <Accordion
        type="multiple"
        className="rounded-card border border-border bg-card px-4"
      >
        {block.items.map((item) => (
          <AccordionItem key={item.id} value={item.id}>
            <AccordionTrigger>{item.title}</AccordionTrigger>
            <AccordionContent>
              <TabBody item={item} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    );
  }

  return (
    <Tabs
      defaultValue={first.id}
      className="rounded-card border border-border bg-card p-4"
    >
      <TabsList className="flex-wrap">
        {block.items.map((item) => (
          <TabsTrigger key={item.id} value={item.id}>
            {item.title}
          </TabsTrigger>
        ))}
      </TabsList>
      {block.items.map((item) => (
        <TabsContent key={item.id} value={item.id} className="pt-4">
          <TabBody item={item} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

/**
 * An introduction, then each step on its own with Back and Next — the order
 * is the point, so the steps are not all laid out at once.
 */
export function ProcessView({ block }: { block: ProcessBlock }) {
  // -1 is the introduction.
  const [at, setAt] = useState(-1);
  const headingId = useId();
  const step = at >= 0 ? block.steps[at] : undefined;
  const last = at === block.steps.length - 1;

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-5 rounded-card border border-border bg-card p-6"
    >
      {step ? (
        <>
          <div className="flex items-center gap-2" aria-hidden>
            {block.steps.map((item, index) => (
              <span
                key={item.id}
                className={cn(
                  "h-1.5 flex-1 rounded-full",
                  index <= at ? "bg-primary" : "bg-muted",
                )}
              />
            ))}
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Step {at + 1} of {block.steps.length}
          </p>
          <h3 id={headingId} className="font-display text-xl text-balance">
            {step.title}
          </h3>
          <div
            className={cn(
              "gap-6",
              step.image && "grid md:grid-cols-[minmax(0,1fr)_16rem]",
            )}
          >
            <Html html={step.html} />
            {step.image ? <Picture image={step.image} className="w-full" /> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              variant="outline"
              onClick={() => {
                setAt((current) => current - 1);
              }}
            >
              <CaretLeft weight={ICON_WEIGHT} aria-hidden />
              {at === 0 ? "Introduction" : "Back"}
            </Button>
            {last ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setAt(-1);
                }}
              >
                <ArrowCounterClockwise weight={ICON_WEIGHT} aria-hidden />
                Start again
              </Button>
            ) : (
              <Button
                onClick={() => {
                  setAt((current) => current + 1);
                }}
              >
                Next
                <CaretRight weight={ICON_WEIGHT} aria-hidden />
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <h3 id={headingId} className="font-display text-xl text-balance">
            {block.intro.title}
          </h3>
          <Html html={block.intro.html} />
          <Button
            onClick={() => {
              setAt(0);
            }}
          >
            Start
            <ArrowRight weight={ICON_WEIGHT} aria-hidden />
          </Button>
        </>
      )}
    </section>
  );
}

/**
 * A picture with numbered markers. Each marker is a button; the one chosen
 * opens its label under the picture rather than in a bubble over it, where
 * it would hide the very part it is about — and where a screen reader would
 * find it out of order.
 */
export function LabelledGraphicView({ block }: { block: LabelledGraphicBlock }) {
  const [open, setOpen] = useState<string | null>(null);
  const marker = block.markers.find((item) => item.id === open);

  return (
    <figure className="space-y-3">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served by the API rather than next/image */}
        <img
          src={block.image.url}
          alt={block.image.alt}
          loading="lazy"
          className="w-full rounded-card border border-border"
        />
        {block.markers.map((item, index) => (
          <button
            key={item.id}
            type="button"
            aria-expanded={open === item.id}
            aria-label={`${String(index + 1)}: ${item.title}`}
            onClick={() => {
              setOpen((current) => (current === item.id ? null : item.id));
            }}
            style={{ left: `${String(item.x)}%`, top: `${String(item.y)}%` }}
            className={cn(
              "absolute flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-sm font-medium shadow-overlay transition-transform duration-150 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none motion-safe:hover:scale-110",
              open === item.id
                ? "bg-foreground text-background"
                : "bg-primary text-primary-foreground",
            )}
          >
            {index + 1}
          </button>
        ))}
      </div>

      <div aria-live="polite" className="min-h-6">
        {marker ? (
          <div className="rounded-card border border-border bg-card p-4">
            <p className="font-medium">
              {block.markers.indexOf(marker) + 1}. {marker.title}
            </p>
            {marker.text ? (
              <p className="max-w-reading pt-1 text-pretty text-muted-foreground">
                {marker.text}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Press a number on the picture to see what it marks.
          </p>
        )}
      </div>

      {block.image.caption ? (
        <figcaption className="text-sm text-muted-foreground">
          {block.image.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

const colour = (index: number) => `var(--chart-${String((index % 5) + 1)})`;

function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
}

/** Bars or a line, on a scale that includes zero. */
function AxisChart({ block }: { block: ChartBlock }) {
  const width = 640;
  const height = 280;
  const pad = { top: 24, right: 16, bottom: 44, left: 16 };
  const values = block.rows.map((row) => row.value);
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const span = top - bottom || 1;
  const y = (value: number) =>
    pad.top + ((top - value) / span) * (height - pad.top - pad.bottom);
  const slot = (width - pad.left - pad.right) / block.rows.length;
  const x = (index: number) => pad.left + slot * index + slot / 2;
  const zero = y(0);

  return (
    <svg
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      className="w-full"
      aria-hidden
    >
      <line
        x1={pad.left}
        x2={width - pad.right}
        y1={zero}
        y2={zero}
        className="stroke-border"
        strokeWidth={1}
      />
      {block.chart === "BAR" ? (
        block.rows.map((row, index) => {
          const barWidth = Math.min(64, slot * 0.6);
          return (
            <rect
              key={`${String(index)}-${row.label}`}
              x={x(index) - barWidth / 2}
              y={Math.min(y(row.value), zero)}
              width={barWidth}
              height={Math.max(1, Math.abs(zero - y(row.value)))}
              rx={4}
              style={{ fill: colour(index) }}
            />
          );
        })
      ) : (
        <polyline
          points={block.rows
            .map((row, index) => `${String(x(index))},${String(y(row.value))}`)
            .join(" ")}
          fill="none"
          strokeWidth={3}
          strokeLinejoin="round"
          style={{ stroke: colour(0) }}
        />
      )}
      {block.chart === "LINE"
        ? block.rows.map((row, index) => (
            <circle
              key={`${String(index)}-${row.label}`}
              cx={x(index)}
              cy={y(row.value)}
              r={5}
              style={{ fill: colour(0) }}
            />
          ))
        : null}
      {block.rows.map((row, index) => (
        <g
          key={`${String(index)}-${row.label}-text`}
          className="fill-current text-muted-foreground"
        >
          <text
            x={x(index)}
            y={y(row.value) - 8}
            textAnchor="middle"
            fontSize={13}
            className="fill-foreground"
          >
            {formatNumber(row.value)}
          </text>
          <text
            x={x(index)}
            y={height - pad.bottom + 22}
            textAnchor="middle"
            fontSize={13}
          >
            {row.label.length > 14 ? `${row.label.slice(0, 13)}…` : row.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** A pie, a ring, or half a ring, with a key beside it. */
function RoundChart({ block }: { block: ChartBlock }) {
  const parts = block.rows.map((row) => Math.max(0, row.value));
  const total = parts.reduce((sum, value) => sum + value, 0) || 1;
  const half = block.chart === "HALF_DONUT";
  const sweep = half ? Math.PI : 2 * Math.PI;
  const start = half ? Math.PI : -Math.PI / 2;
  const radius = 90;
  const inner = block.chart === "PIE" ? 0 : 54;
  const cx = 110;
  const cy = half ? 110 : 110;

  const point = (angle: number, r: number) =>
    `${String(cx + r * Math.cos(angle))} ${String(cy + r * Math.sin(angle))}`;

  // Where each slice starts: the shares before it, added up.
  const shares = parts.map((value) => (value / total) * sweep);
  const starts = shares.map(
    (_share, index) =>
      start + shares.slice(0, index).reduce((sum, share) => sum + share, 0),
  );

  const slices = parts.map((_value, index) => {
    const share = shares[index] ?? 0;
    const from = starts[index] ?? start;
    const to = from + share;
    const large = share > Math.PI ? 1 : 0;
    // A whole circle cannot be drawn as one arc; a single slice is a ring.
    const whole = share >= 2 * Math.PI - 1e-6;
    const path = whole
      ? `M ${point(0, radius)} A ${String(radius)} ${String(radius)} 0 1 1 ${point(Math.PI, radius)} A ${String(radius)} ${String(radius)} 0 1 1 ${point(0, radius)}` +
        (inner > 0
          ? ` M ${point(0, inner)} A ${String(inner)} ${String(inner)} 0 1 0 ${point(Math.PI, inner)} A ${String(inner)} ${String(inner)} 0 1 0 ${point(0, inner)}`
          : "")
      : inner > 0
        ? `M ${point(from, radius)} A ${String(radius)} ${String(radius)} 0 ${String(large)} 1 ${point(to, radius)} L ${point(to, inner)} A ${String(inner)} ${String(inner)} 0 ${String(large)} 0 ${point(from, inner)} Z`
        : `M ${String(cx)} ${String(cy)} L ${point(from, radius)} A ${String(radius)} ${String(radius)} 0 ${String(large)} 1 ${point(to, radius)} Z`;
    return { path, index, share };
  });

  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg
        viewBox={`0 0 220 ${half ? "120" : "220"}`}
        className={cn("w-56 shrink-0", half && "h-32")}
        aria-hidden
      >
        {slices.map((slice) =>
          slice.share > 0 ? (
            <path
              key={slice.index}
              d={slice.path}
              fillRule="evenodd"
              className="stroke-card"
              strokeWidth={2}
              style={{ fill: colour(slice.index) }}
            />
          ) : null,
        )}
      </svg>
      <ul className="space-y-1.5 text-sm" aria-hidden>
        {block.rows.map((row, index) => (
          <li key={`${String(index)}-${row.label}`} className="flex items-center gap-2">
            <span
              className="size-3 shrink-0 rounded-sm"
              style={{ background: colour(index) }}
            />
            <span>{row.label}</span>
            <span className="text-muted-foreground tabular-nums">
              {formatNumber(row.value)} (
              {Math.round((Math.max(0, row.value) / total) * 100)}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A chart, drawn here in the theme's chart colours rather than with a charting
 * library: five small shapes from one short table did not justify one. The
 * numbers are always there as a table too, for anyone the drawing does not
 * reach.
 */
export function ChartView({ block }: { block: ChartBlock }) {
  const round =
    block.chart === "PIE" || block.chart === "DONUT" || block.chart === "HALF_DONUT";
  const summary = block.rows
    .map((row) => `${row.label} ${formatNumber(row.value)}`)
    .join(", ");

  return (
    <figure className="space-y-3 rounded-card border border-border bg-card p-5">
      {block.title ? (
        <figcaption className="font-medium">{block.title}</figcaption>
      ) : null}
      <div role="img" aria-label={`${block.title || "Chart"}: ${summary}`}>
        {round ? <RoundChart block={block} /> : <AxisChart block={block} />}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          Show the numbers
        </summary>
        <table className="mt-2 w-full max-w-sm text-left">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="py-1.5 font-medium">
                Label
              </th>
              <th scope="col" className="py-1.5 text-right font-medium">
                Value
              </th>
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, index) => (
              <tr
                key={`${String(index)}-${row.label}`}
                className="border-b border-border"
              >
                <td className="py-1.5">{row.label}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {formatNumber(row.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
