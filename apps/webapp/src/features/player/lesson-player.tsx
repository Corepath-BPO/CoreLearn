"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  CaretLeft,
  CaretRight,
  CheckCircle,
  Clock,
  Keyboard,
  Lock,
  NotePencil,
  PencilSimple,
  PlayCircle,
  TextColumns,
  Warning,
  X,
} from "@phosphor-icons/react/dist/ssr";
import {
  useCompleteUnit,
  useCourseOutline,
  usePlayerUnit,
  usePrefetchPlayerUnit,
  useRecordProgress,
  useSession,
} from "@corelearn/api-client";
import { minimumReadSeconds, toId, type CourseCompletion } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { PLAYER_SHORTCUTS, ShortcutSheet } from "@corelearn/ui/components/shortcut-sheet";
import {
  ErrorIllustration,
  NoCoursesIllustration,
} from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { AssignmentUnit } from "@/features/assignment/assignment-unit";
import { CourseCompleteDialog } from "@/features/player/course-complete-dialog";
import { NotesDrawer } from "@/features/player/notes-drawer";
import { PlayerOutline } from "@/features/player/player-outline";
import { UnitPage, type PageReadiness } from "@/features/player/unit-page";
import { useUnitProgressReporter } from "@/features/player/use-unit-progress";
import { QuizUnit } from "@/features/quiz/quiz-unit";
import { SurveyUnit } from "@/features/player/survey-unit";
import { usePlayerShortcuts } from "@/features/player/use-player-shortcuts";
import { workAreaFor } from "@/lib/navigation";
import { useStoredFlag } from "@/lib/use-stored-flag";

const FOCUS_KEY = "corelearn.player.focus";

/**
 * Off by choice, not by default.
 *
 * WCAG 2.2 SC 2.1.4 wants single-character shortcuts switchable off. The flag
 * stores the *off* state rather than the on state so the hook's `false`
 * default — which is also what the server renders before storage is read —
 * means "shortcuts on", and nobody loses them to a hydration flash.
 */
const SHORTCUTS_OFF_KEY = "corelearn.player.shortcutsOff";

function PlayerSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]" aria-busy>
      <Skeleton className="hidden h-96 rounded-card lg:block" />
      <div className="space-y-4">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="aspect-video w-full rounded-card" />
        <Skeleton className="h-4 w-full" />
      </div>
    </div>
  );
}

export function LessonPlayer({
  courseSlug,
  unitId,
}: {
  courseSlug: string;
  unitId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const session = useSession();
  const player = usePlayerUnit(courseSlug, unitId);
  const courseId = player.data?.courseId ?? "";
  const outline = useCourseOutline(courseId);
  const completeUnit = useCompleteUnit(courseSlug);

  const [focusMode, setFocusMode] = useStoredFlag(FOCUS_KEY);
  const [shortcutsOff, setShortcutsOff] = useStoredFlag(SHORTCUTS_OFF_KEY);
  const [notesOpen, setNotesOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [noteFocusSignal, setNoteFocusSignal] = useState(0);
  const [position, setPosition] = useState(0);
  const [completion, setCompletion] = useState<CourseCompletion | null>(null);
  // What the page still asks before it can be finished, for this lesson only:
  // a report from the last lesson's page is not this one's.
  const [readiness, setReadiness] = useState<{
    unitId: string;
    value: PageReadiness;
  } | null>(null);
  const onReadiness = useCallback(
    (value: PageReadiness) => {
      setReadiness({ unitId, value });
    },
    [unitId],
  );

  // Empty in a preview, which turns every write below into nothing.
  const enrollmentId = player.data?.enrollment?.id ?? "";
  const lessonOpen = player.data !== undefined && !player.data.unit.isLocked;
  const { reportPosition, settle } = useUnitProgressReporter({
    courseSlug,
    enrollmentId,
    unitId,
  });

  /*
   * The first write for a lesson is its opening, and its minimum time is
   * counted from it on the server (DECISIONS 267). Once per lesson shown; a
   * locked one is not opened.
   */
  const { mutate: recordOpening } = useRecordProgress(courseSlug);
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!enrollmentId || !lessonOpen || opened.current === unitId) return;
    opened.current = unitId;
    recordOpening({ enrollmentId: toId(enrollmentId), unitId: toId(unitId) });
  }, [enrollmentId, lessonOpen, recordOpening, unitId]);

  const onPosition = useCallback(
    (blockId: string, seconds: number, watched: number) => {
      setPosition(seconds);
      if (enrollmentId) reportPosition(seconds, blockId, watched);
    },
    [enrollmentId, reportPosition],
  );

  const { mutate: complete, reset: resetCompletion } = completeUnit;
  // A refusal belongs to the lesson it was for, not the next one opened.
  useEffect(() => {
    resetCompletion();
  }, [resetCompletion, unitId]);
  const onComplete = useCallback(() => {
    if (!enrollmentId) return;
    // The last of what was watched goes first, so the server is asked about
    // all of it rather than about the report before last.
    void settle().then(() => {
      complete(
        { enrollmentId: toId(enrollmentId), unitId: toId(unitId), completed: true },
        {
          onSuccess: (result) => {
            // Non-null only when this unit was the last one left in the course.
            if (result.completion) setCompletion(result.completion);
          },
        },
      );
    });
  }, [complete, enrollmentId, settle, unitId]);

  const previousId = player.data?.previousUnitId ?? null;
  const nextId = player.data?.nextUnitId ?? null;
  // On a course whose lessons open in order, Next waits for this one.
  const nextLocked = player.data?.nextUnitLocked ?? false;

  // The next lesson is nearly always where someone goes, and the player is a
  // full route change, so fetching it now turns that into an instant one —
  // unless it is still locked, when there is nothing in it to fetch.
  usePrefetchPlayerUnit(courseSlug, nextLocked ? null : nextId);

  const goTo = useCallback(
    (target: string | null) => {
      if (target) router.push(`/learn/${courseSlug}/${target}` as never);
    },
    [courseSlug, router],
  );

  const togglePlay = useCallback(() => {
    // `hls-video` is a custom element that keeps its <video> in shadow DOM, so
    // a plain "video" selector walks straight past it and the space bar did
    // nothing on the one unit type it was written for. The custom element
    // proxies play/pause/paused, which is all this needs — hence the cast:
    // it is not an HTMLMediaElement, it just behaves like one.
    const media = [...document.querySelectorAll("video, audio, hls-video")]
      .filter((node) => "paused" in node)
      .map((node) => node as unknown as HTMLMediaElement & Element);

    // A page can hold several. The one playing is the one to pause; failing
    // that, the first one on screen is the one somebody is looking at.
    const playing = media.find((item) => !item.paused);
    if (playing) {
      playing.pause();
      return;
    }
    const onScreen = media.find((item) => {
      const box = item.getBoundingClientRect();
      return box.bottom > 0 && box.top < window.innerHeight;
    });
    void (onScreen ?? media[0])?.play();
  }, []);

  usePlayerShortcuts(
    useMemo(
      () => ({
        onPrevious: () => {
          goTo(previousId);
        },
        onNext: () => {
          if (!nextLocked) goTo(nextId);
        },
        onTogglePlay: togglePlay,
        onNewNote: () => {
          setNotesOpen(true);
          setNoteFocusSignal((signal) => signal + 1);
        },
        onToggleFocus: () => {
          setFocusMode(!focusMode);
        },
        onShowShortcuts: () => {
          setShortcutsOpen(true);
        },
      }),
      [focusMode, goTo, nextId, nextLocked, previousId, setFocusMode, togglePlay],
    ),
    !player.isPending && !shortcutsOff,
  );

  if (player.isPending) return <PlayerSkeleton />;

  if (player.error) {
    return (
      <EmptyState
        illustration={<ErrorIllustration />}
        title="This lesson could not load"
        body={player.error.message}
        action={<Button onClick={() => void player.refetch()}>Try again</Button>}
        secondaryAction={
          <Button variant="outline" asChild>
            <Link href={`/courses/${courseSlug}` as never}>Back to the course</Link>
          </Button>
        }
      />
    );
  }

  if (!player.data) return null;

  const {
    unit,
    enrollment,
    progress,
    courseTitle,
    sectionTitle,
    index,
    totalUnits,
    unlockAfter,
  } = player.data;
  // Null while the lesson is locked: it has not been sent.
  const content = unit.content;
  // Somebody who builds courses, on one they are not enrolled on: they see
  // what learners get, and nothing they do is recorded. DECISIONS 200.
  const preview = enrollment === null;
  // An instructor's builder is in the instructor area. DECISIONS 216.
  const builderHref = `/${workAreaFor(session.data?.user.role ?? "ADMIN")}/courses/${courseId}`;
  const isComplete = progress?.status === "COMPLETED";
  const earnsCompletion =
    unit.completionCriteria.kind === "PASSED_QUIZ" ||
    unit.completionCriteria.kind === "SUBMITTED";
  // A note is timestamped on a page with one video or audio block: with two,
  // a time alone would not say which one it was in.
  const mediaBlocks =
    content?.type === "PAGE"
      ? content.blocks.filter((block) => block.kind === "VIDEO" || block.kind === "AUDIO")
      : [];
  const timeline = mediaBlocks.length === 1 ? mediaBlocks[0] : undefined;
  const hasTimeline = timeline !== undefined;

  // `?t=` is how a timestamped note links back to its moment.
  const seconds = Number(searchParams.get("t"));
  const seekTo =
    timeline && Number.isFinite(seconds) && seconds > 0
      ? { blockId: timeline.id, seconds }
      : null;

  // What the page still asks, if it is this lesson's page and has said.
  const pageReadiness =
    content?.type === "PAGE" && readiness?.unitId === unit.id ? readiness.value : null;
  const waiting = pageReadiness !== null && !pageReadiness.ready ? pageReadiness : null;
  // A completion the server refused says why, in the footer, until the next try.
  const refusal = completeUnit.isError ? completeUnit.error.message : null;
  const footerHint =
    isComplete || preview || unit.isLocked ? null : (refusal ?? waiting?.hint);
  const HintIcon = refusal
    ? Warning
    : waiting?.kind === "watch"
      ? PlayCircle
      : waiting?.kind === "time"
        ? Clock
        : ArrowDown;

  function renderUnit() {
    if (unit.isLocked || content === null) {
      // DECISIONS 266: the lesson's content is not sent until it opens.
      return (
        <EmptyState
          illustration={
            <span className="flex size-18 items-center justify-center rounded-full bg-muted">
              <Lock size={34} weight={ICON_WEIGHT} className="text-muted-foreground" />
            </span>
          }
          title="This lesson is still locked"
          body={
            unlockAfter
              ? `Lessons in this course open one after another. Finish "${unlockAfter.title}" first, then each lesson after it.`
              : "Lessons in this course open one after another. Finish the ones before it first."
          }
          action={
            unlockAfter ? (
              <Button asChild>
                <Link href={`/learn/${courseSlug}/${unlockAfter.unitId}` as never}>
                  Go to {unlockAfter.title}
                </Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href={`/courses/${courseSlug}` as never}>See the outline</Link>
              </Button>
            )
          }
          secondaryAction={
            unlockAfter ? (
              <Button variant="outline" asChild>
                <Link href={`/courses/${courseSlug}` as never}>See the outline</Link>
              </Button>
            ) : undefined
          }
        />
      );
    }

    // A preview attempt would be saved against the person previewing, and a
    // preview hand-in would land in the marking queue.
    if (preview && (content.type === "QUIZ" || content.type === "ASSIGNMENT")) {
      const isQuiz = content.type === "QUIZ";
      return (
        <EmptyState
          illustration={<NoCoursesIllustration size={72} />}
          title={
            isQuiz
              ? "Quizzes are not taken in a preview"
              : "Work is not handed in from a preview"
          }
          body={
            isQuiz
              ? "Answering here would save an attempt in your name. Check the questions in the builder, or enrol yourself to take it as a learner."
              : "A hand-in here would go to the marking queue. Check the brief in the builder, or enrol yourself to try it as a learner."
          }
          action={
            <Button asChild>
              <Link href={builderHref as never}>Open the builder</Link>
            </Button>
          }
        />
      );
    }

    switch (content.type) {
      case "PAGE":
        return (
          <UnitPage
            // A different lesson is a different page: its parts, its videos'
            // places and what has been played all start again.
            key={unit.id}
            content={content}
            title={unit.title}
            completionCriteria={unit.completionCriteria}
            minimumSeconds={minimumReadSeconds(unit.estimatedMinutes)}
            blockPositions={progress?.blockPositions ?? {}}
            blockWatched={progress?.blockWatched ?? {}}
            seekTo={seekTo}
            alreadyComplete={isComplete}
            showTranscript={!focusMode}
            onPosition={onPosition}
            onComplete={onComplete}
            onReadiness={onReadiness}
          />
        );
      case "QUIZ":
        return (
          <QuizUnit
            quizId={content.quizId}
            unitComplete={isComplete}
            onPassed={onComplete}
            hasNext={nextId !== null}
            onContinue={() => {
              if (nextId) goTo(nextId);
              else router.push(`/courses/${courseSlug}` as never);
            }}
          />
        );
      case "ASSIGNMENT":
        return (
          <AssignmentUnit
            assignmentId={content.assignmentId}
            unitComplete={isComplete}
            onSubmitted={onComplete}
          />
        );
      case "SURVEY":
        return (
          <SurveyUnit
            key={unit.id}
            unitId={unit.id}
            content={content}
            unitComplete={isComplete}
            preview={preview}
            onSubmitted={onComplete}
          />
        );
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-400 items-center gap-3 px-4">
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/courses/${courseSlug}` as never}>
              <ArrowLeft weight={ICON_WEIGHT} />
              <span className="hidden sm:inline">{courseTitle}</span>
              <span className="sm:hidden">Back</span>
            </Link>
          </Button>

          {enrollment ? (
            <div className="mx-auto hidden max-w-sm flex-1 md:block">
              <ProgressBar
                size="sm"
                value={enrollment.progressPercent}
                label={`${courseTitle} progress`}
                minutesRemaining={enrollment.minutesRemaining}
              />
            </div>
          ) : (
            <div className="mx-auto flex min-w-0 items-center gap-2 text-sm">
              <span className="shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-foreground">
                Preview
              </span>
              <span className="hidden truncate text-muted-foreground md:inline">
                What learners see. Nothing you do here is recorded.
              </span>
              <Button variant="ghost" size="sm" asChild className="shrink-0">
                <Link href={builderHref as never}>
                  <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                  <span className="hidden sm:inline">Back to the builder</span>
                  <span className="sm:hidden">Builder</span>
                </Link>
              </Button>
            </div>
          )}

          {/*
            Every one of these keeps its name when its label goes.
            The labels are hidden below `sm` to fit a phone, which left three
            icon-only buttons with no accessible name at all — axe called it,
            correctly, critical. The `aria-label` always contains whatever text
            is on screen at any width, so SC 2.5.3 holds as the labels come and
            go.
          */}
          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              aria-label="Outline"
              className="lg:hidden"
              onClick={() => {
                setOutlineOpen(true);
              }}
            >
              <TextColumns weight={ICON_WEIGHT} />
              <span className="hidden sm:inline">Outline</span>
            </Button>
            <Button
              variant={notesOpen ? "secondary" : "ghost"}
              size="sm"
              aria-label="Notes"
              onClick={() => {
                setNotesOpen((open) => !open);
              }}
              aria-pressed={notesOpen}
            >
              <NotePencil weight={ICON_WEIGHT} />
              <span className="hidden sm:inline">Notes</span>
            </Button>
            <Button
              variant={focusMode ? "secondary" : "ghost"}
              size="sm"
              aria-label="Focus"
              onClick={() => {
                setFocusMode(!focusMode);
              }}
              aria-pressed={focusMode}
            >
              <span className="hidden sm:inline">Focus</span>
              <span className="sm:hidden">F</span>
            </Button>

            {/* A visible way in, because the switch that turns the shortcuts
                off lives on this sheet — and reaching it only by pressing "?"
                would strand anyone who had just used it. */}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Keyboard shortcuts"
              onClick={() => {
                setShortcutsOpen(true);
              }}
            >
              <Keyboard weight={ICON_WEIGHT} />
            </Button>
          </div>
        </div>
      </header>

      <div
        className={cn(
          "mx-auto grid w-full max-w-400 flex-1 gap-6 px-4 py-6",
          !focusMode && "lg:grid-cols-[260px_minmax(0,1fr)]",
          !focusMode && notesOpen && "xl:grid-cols-[260px_minmax(0,1fr)_320px]",
          focusMode && notesOpen && "xl:grid-cols-[minmax(0,1fr)_320px]",
        )}
      >
        {!focusMode ? (
          <aside className="hidden lg:block">
            {outline.data ? (
              <PlayerOutline
                outline={outline.data}
                courseSlug={courseSlug}
                currentUnitId={unitId}
              />
            ) : (
              <div className="space-y-2" aria-busy>
                {[0, 1, 2, 3, 4].map((row) => (
                  <Skeleton key={row} className="h-11 w-full" />
                ))}
              </div>
            )}
          </aside>
        ) : null}

        <main className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {sectionTitle} · Lesson {index + 1} of {totalUnits}
          </p>
          <h1 className="mt-1 pb-5 font-display text-2xl text-balance">{unit.title}</h1>
          {renderUnit()}
        </main>

        {notesOpen ? (
          <aside className="hidden rounded-card border border-border bg-card xl:block">
            <NotesDrawer
              unitId={unitId}
              currentPosition={hasTimeline ? position : null}
              focusSignal={noteFocusSignal}
            />
          </aside>
        ) : null}
      </div>

      {/* Sticky on phones, where the footer would otherwise be a scroll away. */}
      <footer className="sticky bottom-0 border-t border-border bg-background/90 backdrop-blur">
        {/*
          One row from sm up: Previous, what is left with Mark complete beside
          it, Next. On a phone what is left takes a row of its own above the
          buttons, because it is the reason the buttons are greyed out — it
          used to be hidden there. One element either way, so a screen reader
          hears it once.
        */}
        <div className="mx-auto flex max-w-400 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:min-h-16 sm:flex-nowrap sm:py-2.5">
          <Button
            variant="outline"
            aria-label="Previous lesson"
            onClick={() => {
              goTo(previousId);
            }}
            disabled={!previousId}
          >
            <CaretLeft weight={ICON_WEIGHT} />
            <span className="hidden sm:inline">Previous</span>
          </Button>

          {footerHint ? (
            <p
              id="lesson-finish-hint"
              role={refusal ? "alert" : "status"}
              className={cn(
                "order-first flex basis-full items-center justify-center gap-2 text-center text-sm text-pretty sm:order-none sm:ml-auto sm:basis-auto sm:text-left",
                refusal ? "text-warning-foreground" : "text-muted-foreground",
              )}
            >
              <HintIcon size={18} weight={ICON_WEIGHT} aria-hidden className="shrink-0" />
              {footerHint}
            </p>
          ) : null}

          {unit.isLocked ? (
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Lock size={16} weight={ICON_WEIGHT} aria-hidden />
              Locked
            </span>
          ) : preview ? (
            <span className="hidden text-sm text-muted-foreground sm:inline">
              Lessons are not marked complete in a preview
            </span>
          ) : isComplete ? (
            <span className="flex items-center gap-2 text-sm font-medium text-primary-strong">
              <CheckCircle size={18} weight="fill" aria-hidden />
              Completed
            </span>
          ) : earnsCompletion ? (
            // Passing the quiz or handing the work in is what finishes these,
            // so a button claiming otherwise would be a lie you could click.
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {unit.completionCriteria.kind === "PASSED_QUIZ"
                ? "Pass the quiz to finish this lesson"
                : "Hand your work in to finish this lesson"}
            </span>
          ) : (
            // Greyed out until the page has had what it asks: read to the end,
            // open long enough, its must-watch videos watched. The server
            // refuses a finish without them anyway. DECISIONS 267.
            <Button
              variant="secondary"
              className={cn("flex-1 sm:flex-none", footerHint && "sm:mr-auto")}
              onClick={onComplete}
              disabled={completeUnit.isPending || pageReadiness?.ready !== true}
              aria-describedby={footerHint ? "lesson-finish-hint" : undefined}
            >
              {completeUnit.isPending ? "Saving…" : "Mark complete"}
            </Button>
          )}

          <Button
            // Greyed rather than green while it waits: a locked door, not a way on.
            variant={nextLocked ? "secondary" : "default"}
            onClick={() => {
              goTo(nextId);
            }}
            disabled={!nextId || nextLocked}
            aria-label={nextLocked ? "Next lesson, locked" : undefined}
            aria-describedby={nextLocked && footerHint ? "lesson-finish-hint" : undefined}
          >
            {nextLocked ? <Lock weight={ICON_WEIGHT} aria-hidden /> : null}
            <span className="hidden sm:inline">Next lesson</span>
            <span className="sm:hidden">Next</span>
            {nextLocked ? null : <CaretRight weight={ICON_WEIGHT} />}
          </Button>
        </div>
      </footer>

      {/* Outline as a drawer on small screens. */}
      {outlineOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-foreground/30"
            aria-label="Close the outline"
            onClick={() => {
              setOutlineOpen(false);
            }}
          />
          <div className="absolute inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col bg-card shadow-overlay">
            <div className="flex h-14 items-center justify-between border-b border-border px-3">
              <p className="font-medium">Course outline</p>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  setOutlineOpen(false);
                }}
                aria-label="Close the outline"
              >
                <X />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              {outline.data ? (
                <PlayerOutline
                  outline={outline.data}
                  courseSlug={courseSlug}
                  currentUnitId={unitId}
                  onNavigate={() => {
                    setOutlineOpen(false);
                  }}
                />
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Notes as a drawer below xl, where there is no room for a third column. */}
      {notesOpen ? (
        <div className="fixed inset-0 z-50 xl:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-foreground/30"
            aria-label="Close notes"
            onClick={() => {
              setNotesOpen(false);
            }}
          />
          <div className="absolute inset-y-0 right-0 flex w-96 max-w-[90vw] flex-col bg-card shadow-overlay">
            <div className="flex h-14 items-center justify-between border-b border-border px-3">
              <p className="font-medium">Notes</p>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  setNotesOpen(false);
                }}
                aria-label="Close notes"
              >
                <X />
              </Button>
            </div>
            <NotesDrawer
              unitId={unitId}
              currentPosition={hasTimeline ? position : null}
              focusSignal={noteFocusSignal}
            />
          </div>
        </div>
      ) : null}

      <ShortcutSheet
        open={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
        groups={PLAYER_SHORTCUTS}
        enabled={!shortcutsOff}
        onEnabledChange={(enabled) => {
          setShortcutsOff(!enabled);
        }}
      />

      {completion ? (
        <CourseCompleteDialog
          completion={completion}
          open
          onOpenChange={(next) => {
            if (!next) setCompletion(null);
          }}
        />
      ) : null}
    </div>
  );
}
