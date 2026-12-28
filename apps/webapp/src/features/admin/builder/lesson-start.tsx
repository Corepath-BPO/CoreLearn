"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Layout, PencilSimpleLine } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

import {
  LESSON_TEMPLATES,
  kindsOfTemplate,
  type LessonTemplate,
} from "@/features/admin/builder/lesson-templates";
import { BLOCK_KINDS } from "@/features/admin/builder/page-editor";
import { LESSON_BUILDER_NAME } from "@/features/admin/builder/unit-icons";

const CARD =
  "rounded-card border border-border bg-background text-left transition-colors duration-150 hover:border-primary hover:bg-primary-soft/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";

/**
 * The ways a lesson can be started. Only the ones that work are here: a
 * choice that cannot be taken is not offered, not even greyed out
 * (DECISIONS 302). Importing a document and writing with AI join this list
 * when there is something behind them.
 */
const WAYS: {
  id: "scratch" | "template";
  label: string;
  line: string;
  icon: PhosphorIcon;
}[] = [
  {
    id: "scratch",
    label: "Start from scratch",
    line: "An empty page. Add text, video, questions and the rest, a block at a time.",
    icon: PencilSimpleLine,
  },
  {
    id: "template",
    label: "Use a template",
    line: "A ready-made layout with every block in place, for you to fill in.",
    icon: Layout,
  },
];

const KIND_LABEL = Object.fromEntries(
  BLOCK_KINDS.map((entry) => [entry.kind, entry]),
) as Record<(typeof BLOCK_KINDS)[number]["kind"], (typeof BLOCK_KINDS)[number]>;

/**
 * What a lesson nobody has started opens on: how to start it. DECISIONS 304.
 *
 * It used to ask what the lesson starts with (276), five kinds of first part.
 * That question is now answered either before the lesson exists — Add offers
 * a video or a PDF by name — or by the first block picked from the bar under
 * an empty page. What is asked here is the one thing neither can answer:
 * whether to begin with nothing or with a layout.
 *
 * Picking is not saving. Either way the lesson is a draft in the editor until
 * Save, and Discard brings this back.
 */
export function LessonStart({
  onScratch,
  onTemplate,
}: {
  onScratch: () => void;
  onTemplate: (template: LessonTemplate) => void;
}) {
  const [choosing, setChoosing] = useState<"way" | "template">("way");
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // The list replaces the two choices, taking the button that had focus with
  // it; the new heading takes focus so a keyboard is not left at the top of
  // the page. Not on first render: opening a lesson should not move focus.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [choosing]);

  function show(next: "way" | "template") {
    moved.current = true;
    setChoosing(next);
  }

  return (
    <section
      aria-labelledby="lesson-start"
      className="rounded-card border border-border bg-card p-6"
    >
      {choosing === "way" ? (
        <>
          <p className="pb-1 text-sm font-medium text-primary-strong">
            {LESSON_BUILDER_NAME}
          </p>
          <h2
            id="lesson-start"
            ref={heading}
            tabIndex={-1}
            className="font-display text-xl text-balance focus-visible:outline-none"
          >
            How do you want to start this lesson?
          </h2>
          <p className="pt-1 text-sm text-pretty text-muted-foreground">
            Either way it is an ordinary lesson afterwards: you can add, move and remove
            anything.
          </p>
          <div className="grid gap-3 pt-5 sm:grid-cols-2">
            {WAYS.map((way) => {
              const Icon = way.icon;
              return (
                <button
                  key={way.id}
                  type="button"
                  className={`${CARD} flex flex-col items-start gap-3 p-5`}
                  onClick={() => {
                    if (way.id === "scratch") onScratch();
                    else show("template");
                  }}
                >
                  <span className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
                    <Icon size={24} weight={ICON_WEIGHT} aria-hidden />
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="font-display text-lg">{way.label}</span>
                    <span className="text-sm text-pretty text-muted-foreground">
                      {way.line}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-mt-2 mb-2 -ml-3"
            onClick={() => {
              show("way");
            }}
          >
            <ArrowLeft weight={ICON_WEIGHT} aria-hidden />
            Back
          </Button>
          <h2
            id="lesson-start"
            ref={heading}
            tabIndex={-1}
            className="font-display text-xl text-balance focus-visible:outline-none"
          >
            Pick a template
          </h2>
          <p className="pt-1 text-sm text-pretty text-muted-foreground">
            Each one puts its blocks in the lesson for you to fill in. Nothing is saved
            until you save.
          </p>
          <ul className="grid gap-3 pt-5 sm:grid-cols-2">
            {LESSON_TEMPLATES.map((template) => (
              <li key={template.id} className="flex">
                <button
                  type="button"
                  className={`${CARD} flex w-full flex-col gap-3 p-4`}
                  onClick={() => {
                    onTemplate(template);
                  }}
                >
                  <span className="flex flex-col gap-1">
                    <span className="font-medium">{template.name}</span>
                    <span className="text-sm text-pretty text-muted-foreground">
                      {template.line}
                    </span>
                  </span>
                  <span className="mt-auto flex flex-wrap gap-1.5">
                    {kindsOfTemplate(template).map((kind) => {
                      const { label, icon: KindIcon } = KIND_LABEL[kind];
                      return (
                        <span
                          key={kind}
                          className="flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground"
                        >
                          <KindIcon size={14} weight={ICON_WEIGHT} aria-hidden />
                          {label}
                        </span>
                      );
                    })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
