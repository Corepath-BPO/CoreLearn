"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  FileArrowUp,
  Layout,
  PencilSimpleLine,
  UploadSimple,
} from "@phosphor-icons/react/dist/ssr";
import { useImportLessonDocument } from "@corelearn/api-client";
import type { ImportedLesson } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Label } from "@corelearn/ui/components/label";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

import {
  IMPORT_ACCEPT,
  IMPORT_HINT,
  importProblem,
} from "@/features/admin/builder/lesson-import";

import {
  LESSON_TEMPLATES,
  kindsOfTemplate,
  type LessonTemplate,
} from "@/features/admin/builder/lesson-templates";
import { BLOCK_KINDS } from "@/features/admin/builder/page-editor";
import { LESSON_BUILDER_NAME } from "@/features/admin/builder/unit-icons";
import { useReportUpload } from "@/features/files/uploads-in-progress";

const CARD =
  "rounded-card border border-border bg-background text-left transition-colors duration-150 hover:border-primary hover:bg-primary-soft/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";

/**
 * The ways a lesson can be started. Only the ones that work are here: a
 * choice that cannot be taken is not offered, not even greyed out
 * (DECISIONS 302). Writing with AI joins this list when there is something
 * behind it.
 */
type Way = "scratch" | "import" | "template";

const WAYS: {
  id: Way;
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
    id: "import",
    label: "Import from document",
    line: "A Word document or a PDF. Its text becomes the lesson, ready for you to edit.",
    icon: FileArrowUp,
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
 * whether to begin with nothing, with a document already written, or with a
 * layout.
 *
 * Picking is not saving. Whichever it is, the lesson is a draft in the editor
 * until Save, and Discard brings this back.
 */
export function LessonStart({
  onScratch,
  onImported,
  onTemplate,
}: {
  onScratch: () => void;
  /** A document was read: its page, and what the file was called. */
  onImported: (lesson: ImportedLesson, fileName: string) => void;
  onTemplate: (template: LessonTemplate) => void;
}) {
  const [choosing, setChoosing] = useState<"way" | "import" | "template">("way");
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // The list replaces the two choices, taking the button that had focus with
  // it; the new heading takes focus so a keyboard is not left at the top of
  // the page. Not on first render: opening a lesson should not move focus.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [choosing]);

  function show(next: "way" | "import" | "template") {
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
          <div className="grid gap-3 pt-5 sm:grid-cols-3">
            {WAYS.map((way) => {
              const Icon = way.icon;
              return (
                <button
                  key={way.id}
                  type="button"
                  className={`${CARD} flex flex-col items-start gap-3 p-5`}
                  onClick={() => {
                    if (way.id === "scratch") onScratch();
                    else show(way.id);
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
      ) : choosing === "import" ? (
        <>
          <Back
            onClick={() => {
              show("way");
            }}
          />
          <h2
            id="lesson-start"
            ref={heading}
            tabIndex={-1}
            className="font-display text-xl text-balance focus-visible:outline-none"
          >
            Import a document
          </h2>
          <p className="pt-1 text-sm text-pretty text-muted-foreground">
            A Word document&rsquo;s text becomes the lesson, a block for each of its
            sections. A PDF becomes a lesson that shows it. Nothing is saved until you
            save.
          </p>
          <ImportDocument onImported={onImported} />
        </>
      ) : (
        <>
          <Back
            onClick={() => {
              show("way");
            }}
          />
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

function Back({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="-mt-2 mb-2 -ml-3"
      onClick={onClick}
    >
      <ArrowLeft weight={ICON_WEIGHT} aria-hidden />
      Back
    </Button>
  );
}

/**
 * Choosing the document, and waiting for it to be read. DECISIONS 305.
 *
 * As `UploadButton`: a real file input clicked through a ref, the sending
 * started the moment a file is chosen, and the form told while it runs so
 * Save and leaving wait. It is its own control rather than that one because
 * what comes back is a page and not a file's address, and the limit depends
 * on which of the two kinds of document was chosen.
 */
function ImportDocument({
  onImported,
}: {
  onImported: (lesson: ImportedLesson, fileName: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<AbortController | null>(null);
  const importing = useImportLessonDocument();
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  useReportUpload(importing.isPending);

  const latestOnImported = useRef(onImported);
  useEffect(() => {
    latestOnImported.current = onImported;
  });
  // Nothing to fill once this has gone: Back, or another lesson was opened.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancel.current?.abort();
    };
  }, []);

  function take(file: File | undefined) {
    if (!file) return;

    const refusal = importProblem(file);
    if (refusal !== null) {
      setProblem(refusal);
      return;
    }

    setProblem(null);
    setProgress(0);
    cancel.current = new AbortController();
    importing
      .mutateAsync({ file, onProgress: setProgress, signal: cancel.current.signal })
      .then(
        (lesson) => {
          if (mounted.current) latestOnImported.current(lesson, file.name);
        },
        (error: unknown) => {
          // Stopped on purpose: nothing went wrong, so nothing to say.
          if (!(error instanceof Error) || error.name === "AbortError") return;
          if (mounted.current) setProblem(error.message);
        },
      );
  }

  return (
    <div className="pt-5">
      <Label htmlFor="lesson-import-file" className="sr-only">
        Choose a document to import
      </Label>
      <input
        ref={input}
        id="lesson-import-file"
        type="file"
        accept={IMPORT_ACCEPT}
        className="sr-only"
        onChange={(event) => {
          take(event.target.files?.[0]);
          // Cleared so choosing the same file again still fires a change.
          event.target.value = "";
        }}
      />
      {importing.isPending ? (
        <div className="flex items-center gap-3">
          <ProgressBar
            size="sm"
            value={Math.round(progress * 100)}
            label="Import progress"
            className="min-w-0 flex-1"
          />
          <span role="status" className="shrink-0 text-sm text-muted-foreground">
            {progress >= 1 ? "Reading the document…" : "Sending the document…"}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              cancel.current?.abort();
            }}
          >
            Cancel
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            input.current?.click();
          }}
        >
          <UploadSimple weight={ICON_WEIGHT} aria-hidden />
          Choose a document
        </Button>
      )}
      <p className="pt-2 text-sm text-muted-foreground">{IMPORT_HINT}</p>
      {problem !== null ? (
        <p role="alert" className="pt-1.5 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
