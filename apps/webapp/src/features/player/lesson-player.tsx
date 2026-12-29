"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  CaretLeft,
  CaretRight,
  CheckCircle,
  CircleNotch,
  Keyboard,
  ListBullets,
  Lock,
  NotePencil,
  PencilSimple,
  PlayCircle,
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
import {
  isPageUnitType,
  toId,
  type CourseCompletion,
  type CourseOutline,
  type PlayerUnit,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { PLAYER_SHORTCUTS, ShortcutSheet } from "@corelearn/ui/components/shortcut-sheet";
import {
  ErrorIllustration,
  NoCoursesIllustration,
} from "@corelearn/ui/components/illustrations";
import { UNIT_TYPE_LABELS } from "@corelearn/ui/components/unit-status-icon";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { AssignmentUnit } from "@/features/assignment/assignment-unit";
import { useCourseHome } from "@/features/course/use-course-home";
import {
  lessonTotals,
  moduleIndexOf,
  modulesOf,
} from "@/features/course/outline-progress";
import { CourseCompleteDialog } from "@/features/player/course-complete-dialog";
import {
  gatesOf,
  PART_LABEL,
  partTitle,
  partWith,
  partsOf,
  stagedVideoIn,
  type LessonPart,
} from "@/features/player/lesson-parts";
import { useHoldBars, useLessonStage } from "@/features/player/lesson-stage";
import { ModuleBand } from "@/features/player/module-band";
import { NotesDrawer } from "@/features/player/notes-drawer";
import {
  PlayerFooterProvider,
  usePlayerFooterSlot,
} from "@/features/player/player-footer";
import { PlayerOutline } from "@/features/player/player-outline";
import { StageEndPanel, type NextStop } from "@/features/player/stage-end-panel";
import { SurveyUnit } from "@/features/player/survey-unit";
import { MustWatchChip, UnitPage, type PartReadiness } from "@/features/player/unit-page";
import { usePlayerShortcuts } from "@/features/player/use-player-shortcuts";
import { STAGE_BAR } from "@/features/player/use-stage-bars";
import { useUnitProgressReporter } from "@/features/player/use-unit-progress";
import { QuizUnit } from "@/features/quiz/quiz-unit";
import { workAreaFor } from "@/lib/navigation";
import { useStoredFlag } from "@/lib/use-stored-flag";

/**
 * Off by choice, not by default.
 *
 * WCAG 2.2 SC 2.1.4 wants single-character shortcuts switchable off. The flag
 * stores the *off* state rather than the on state so the hook's `false`
 * default — which is also what the server renders before storage is read —
 * means "shortcuts on", and nobody loses them to a hydration flash.
 */
const SHORTCUTS_OFF_KEY = "corelearn.player.shortcutsOff";

/** Where a learner got to in a lesson, so leaving halfway comes back there. */
function partKey(enrollmentId: string, unitId: string): string {
  return `corelearn.player.part.${enrollmentId}.${unitId}`;
}

function storedPart(key: string): number | null {
  try {
    const value = Number(window.localStorage.getItem(key));
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function partsIn(unit: PlayerUnit["unit"]): LessonPart[] {
  return unit.content?.type === "PAGE" && !unit.isLocked
    ? partsOf(unit.content.blocks)
    : [];
}

/** The part a lesson opens on: where the learner left it, unless it is done. */
function openingPart({ enrollment, progress, unit }: PlayerUnit, partCount: number) {
  if (!enrollment || progress?.status === "COMPLETED") return 0;
  const stored = storedPart(partKey(enrollment.id, unit.id)) ?? 0;
  return Math.min(Math.max(0, partCount - 1), stored);
}

/** The bars over a video in full screen: a dark panel, and how they come and go. */
const STAGE_BAR_CLASS =
  "fixed inset-x-0 z-20 bg-background/80 transition-opacity duration-200 motion-reduce:transition-none group-data-[bars=hidden]/stage:pointer-events-none group-data-[bars=hidden]/stage:opacity-0";
/** Clear of the edges, where a phone's own gestures are. */
const STAGE_BAR_SIDES =
  "pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))]";

function playFromStart(video: HTMLVideoElement) {
  video.currentTime = 0;
  void video.play();
}

function PlayerSkeleton() {
  const { mode, headingTo } = useLessonStage();
  if (mode !== "normal") {
    return (
      <div
        aria-busy
        className="fixed inset-0 flex flex-col items-center justify-center gap-3"
      >
        <CircleNotch
          size={36}
          weight={ICON_WEIGHT}
          aria-hidden
          className="animate-spin motion-reduce:animate-none"
        />
        <p>Loading {headingTo ?? "the lesson"}…</p>
      </div>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col" aria-busy>
      <div className="h-16 border-b border-border" />
      <div className="border-b border-border bg-card">
        <div className="mx-auto max-w-260 space-y-5 px-4 pt-14 pb-12 sm:px-8">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-14 w-3/4" />
          <Skeleton className="h-6 w-2/3" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-260 space-y-4 px-4 pt-11 sm:px-8">
        <Skeleton className="h-32 w-full rounded-hero" />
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
  const player = usePlayerUnit(courseSlug, unitId);
  const { mode, exit } = useLessonStage();
  const courseHome = useCourseHome(courseSlug);

  // What went wrong is not a video.
  const failed = player.error !== null;
  useEffect(() => {
    if (failed && mode !== "normal") exit({ toTop: true });
  }, [exit, failed, mode]);

  if (player.isPending) return <PlayerSkeleton />;

  if (player.error) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <EmptyState
          illustration={<ErrorIllustration />}
          title="This lesson could not load"
          body={player.error.message}
          action={<Button onClick={() => void player.refetch()}>Try again</Button>}
          secondaryAction={
            <Button variant="outline" asChild>
              <Link href={courseHome}>Back to the course</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (!player.data) return null;

  // One screen per lesson: its part, its drawers and what it has said about
  // itself all start again with the next one.
  return (
    <LessonScreen
      key={unitId}
      courseSlug={courseSlug}
      unitId={unitId}
      data={player.data}
    />
  );
}

/** A panel over the lesson, from one side, closed by Escape or a click outside. */
function Drawer({
  side,
  label,
  onClose,
  children,
  footer,
}: {
  side: "left" | "right";
  label: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      // Back to whatever opened it.
      opener?.focus({ preventScroll: true });
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        tabIndex={-1}
        className={cn(
          "absolute inset-0 size-full cursor-default",
          side === "left" ? "bg-black/60" : "bg-black/45",
        )}
        aria-label={`Close ${label.toLowerCase()}`}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={cn(
          "absolute inset-y-0 flex flex-col border-border bg-card shadow-overlay",
          side === "left"
            ? "left-0 w-105 max-w-[88vw] border-r"
            : "right-0 w-100 max-w-[90vw] border-l",
        )}
      >
        <div className="flex min-h-16 items-center justify-between border-b border-border pr-3 pl-5">
          <p className="font-display text-[19px] font-semibold">{label}</p>
          <Button
            ref={closeRef}
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={`Close ${label.toLowerCase()}`}
          >
            <X />
          </Button>
        </div>
        {children}
        {footer}
      </div>
    </div>
  );
}

/** The course's progress bar, one piece per module, each as wide as its lessons. */
function ModuleBar({
  outline,
  current,
}: {
  outline: CourseOutline;
  /** The module on screen, 0-based. */
  current: number;
}) {
  const modules = modulesOf(outline);
  const totals = lessonTotals(outline);
  return (
    <div
      role="progressbar"
      aria-label="Course progress, one piece per module"
      aria-valuemin={0}
      aria-valuemax={totals.total}
      aria-valuenow={totals.done}
      aria-valuetext={`${String(totals.done)} of ${String(totals.total)} lessons done, ${String(totals.percent)}%`}
      className="flex gap-1"
    >
      {modules.map((entry, index) => (
        <div
          key={entry.id}
          title={`Module ${String(entry.number)}: ${entry.title} · ${String(entry.percent)}%`}
          style={{ flex: `${String(Math.max(1, entry.total))} 1 0` }}
          className={cn(
            "h-1.5 overflow-hidden rounded-full",
            index === current ? "bg-input/50" : "bg-muted",
          )}
        >
          <div
            className="h-1.5 bg-primary"
            style={{ width: `${String(entry.percent)}%` }}
          />
        </div>
      ))}
    </div>
  );
}

function LessonScreen({
  courseSlug,
  unitId,
  data,
}: {
  courseSlug: string;
  unitId: string;
  data: PlayerUnit;
}) {
  const router = useRouter();
  const stage = useLessonStage();
  const searchParams = useSearchParams();
  const session = useSession();
  const outline = useCourseOutline(data.courseId);
  const completeUnit = useCompleteUnit(courseSlug);
  // Back to the course, saying where it was opened from (DECISIONS 328).
  const courseHome = useCourseHome(courseSlug);

  const [shortcutsOff, setShortcutsOff] = useStoredFlag(SHORTCUTS_OFF_KEY);
  const [notesOpen, setNotesOpen] = useState(false);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [noteFocusSignal, setNoteFocusSignal] = useState(0);
  const [position, setPosition] = useState(0);
  const [completion, setCompletion] = useState<CourseCompletion | null>(null);
  // Stays once the dialog is closed, so the screen behind it still says so.
  const [courseFinished, setCourseFinished] = useState(false);
  // What the page last said about whether its part lets the learner go on,
  // and which part that was.
  const [readiness, setReadiness] = useState<{
    part: number;
    value: PartReadiness;
  } | null>(null);
  // A running quiz takes the footer over, with its own buttons in it.
  const {
    slot: footerSlot,
    setElement: setFooterElement,
    taken: ownsFooter,
  } = usePlayerFooterSlot();
  const onReadiness = useCallback((value: PartReadiness, at: number) => {
    setReadiness({ part: at, value });
  }, []);

  const {
    unit,
    enrollment,
    progress,
    courseTitle,
    sectionTitle,
    index,
    totalUnits,
    unlockAfter,
  } = data;
  // Null while the lesson is locked: it has not been sent.
  const content = unit.content;
  // Somebody who builds courses, on one they are not enrolled on: they see
  // what learners get, and nothing they do is recorded. DECISIONS 200.
  const preview = enrollment === null;
  // Empty in a preview, which turns every write below into nothing.
  const enrollmentId = enrollment?.id ?? "";
  const isComplete = progress?.status === "COMPLETED";
  const page = content?.type === "PAGE" && !unit.isLocked ? content : null;
  const parts = useMemo(() => partsIn(unit), [unit]);
  const partCount = Math.max(1, parts.length);
  const lessonLabel = `Lesson ${String(index + 1)} of ${String(totalUnits)}`;

  // A note is timestamped on a page with one video or audio block: with two,
  // a time alone would not say which one it was in.
  const mediaBlocks =
    page?.blocks.filter((block) => block.kind === "VIDEO" || block.kind === "AUDIO") ??
    [];
  const timeline = mediaBlocks.length === 1 ? mediaBlocks[0] : undefined;
  // `?t=` is how a timestamped note links back to its moment.
  const seconds = Number(searchParams.get("t"));
  const seekTo =
    timeline && Number.isFinite(seconds) && seconds > 0
      ? { blockId: timeline.id, seconds }
      : null;

  /*
   * Which part opens: the one a timestamped note points into; the last one
   * when Previous came back from the lesson after; where the learner left a
   * lesson they had not finished; otherwise the first.
   */
  const [part, setPart] = useState(() => {
    const last = partCount - 1;
    if (seekTo) {
      const at = partWith(parts, seekTo.blockId);
      if (at >= 0) return at;
    }
    if (searchParams.get("part") === "last") return last;
    return openingPart(data, parts.length);
  });
  const onLastPart = part >= partCount - 1;

  /*
   * The video in full screen, if the screen is full. A part that is not a
   * video leaves full screen on the way in, and starts at its title: it has
   * nothing to gain from the whole screen. DECISIONS 326.
   */
  const { mode: stageMode, enter: enterStage, exit: exitStage } = stage;
  const current = parts[part];
  const stagedVideo =
    stageMode === "normal" ? null : stagedVideoIn(current, stage.blockId);
  const staged = stagedVideo !== null;
  const mainRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (stageMode === "normal" || staged) return;
    exitStage({ toTop: true });
    mainRef.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [exitStage, stageMode, staged]);

  useEffect(() => {
    if (preview || !page) return;
    try {
      window.localStorage.setItem(partKey(enrollmentId, unitId), String(part));
    } catch {
      // Private browsing with storage off: the lesson just opens at the start.
    }
  }, [enrollmentId, page, part, preview, unitId]);

  const goToPart = useCallback(
    (target: number) => {
      setPart(Math.min(partCount - 1, Math.max(0, target)));
      window.scrollTo({ top: 0 });
    },
    [partCount],
  );

  const lessonOpen = !unit.isLocked;
  const { reportPosition, settle } = useUnitProgressReporter({
    courseSlug,
    enrollmentId,
    unitId,
  });

  /*
   * The first write for a lesson is its opening: watched time is credited no
   * faster than the clock allows from it (DECISIONS 268). Once per lesson
   * shown; a locked one is not opened.
   */
  const { mutate: recordOpening } = useRecordProgress(courseSlug);
  const opened = useRef(false);
  useEffect(() => {
    if (!enrollmentId || !lessonOpen || opened.current) return;
    opened.current = true;
    recordOpening({ enrollmentId: toId(enrollmentId), unitId: toId(unitId) });
  }, [enrollmentId, lessonOpen, recordOpening, unitId]);

  const onPosition = useCallback(
    (blockId: string, at: number, watched: number) => {
      setPosition(at);
      if (enrollmentId) reportPosition(at, blockId, watched);
    },
    [enrollmentId, reportPosition],
  );

  const { mutate: complete } = completeUnit;
  /**
   * Finishes the lesson, then `andThen` once the server has it — unless that
   * finished the course, when the finish dialog comes first and stays.
   */
  const finishLesson = useCallback(
    (andThen?: () => void) => {
      if (!enrollmentId) return;
      // The last of what was watched goes first, so the server is asked about
      // all of it rather than about the report before last.
      void settle().then(() => {
        complete(
          { enrollmentId: toId(enrollmentId), unitId: toId(unitId), completed: true },
          {
            onSuccess: (result) => {
              // Non-null only when this unit was the last one left in the course.
              if (result.completion) {
                setCompletion(result.completion);
                setCourseFinished(true);
              } else andThen?.();
            },
          },
        );
      });
    },
    [complete, enrollmentId, settle, unitId],
  );
  const onComplete = useCallback(() => {
    finishLesson();
  }, [finishLesson]);

  const previousId = data.previousUnitId;
  const nextId = data.nextUnitId;
  // On a course whose lessons open in order, Next lesson waits for this one.
  const nextLocked = data.nextUnitLocked;

  // The next lesson is nearly always where someone goes, and the player is a
  // full route change, so fetching it now turns that into an instant one —
  // unless it is still locked, when there is nothing in it to fetch.
  const nextLesson = usePrefetchPlayerUnit(courseSlug, nextLocked ? null : nextId);

  const outlineData = outline.data;
  const { setHeadingTo } = stage;
  const headTo = useCallback(
    (target: string) => {
      const units = outlineData?.sections.flatMap((section) => section.units) ?? [];
      const at = units.findIndex((entry) => entry.id === target);
      setHeadingTo(at < 0 ? "the lesson" : `Lesson ${String(at + 1)}`);
    },
    [outlineData, setHeadingTo],
  );
  const goToLesson = useCallback(
    (target: string | null, query = "") => {
      if (target) {
        headTo(target);
        router.push(`/learn/${courseSlug}/${target}${query}` as never);
      }
    },
    [courseSlug, headTo, router],
  );

  const moduleIndex = outlineData ? moduleIndexOf(outlineData, unitId) : -1;
  const nextModuleIndex =
    outlineData && nextId ? moduleIndexOf(outlineData, nextId) : moduleIndex;
  // Next lesson crosses into the next module: the lesson it opens says this
  // module is done, in a band. Not in a preview, where nothing is.
  const crossesModule = !preview && moduleIndex >= 0 && nextModuleIndex > moduleIndex;
  // Set by the lesson before, on the way in. Shown only once the outline
  // agrees, so an address typed by hand cannot claim a module is done.
  // Compared as text: a missing one read as a number is 0, the first module.
  const moduleBefore = moduleIndex - 1;
  const bandModule =
    outlineData &&
    moduleBefore >= 0 &&
    searchParams.get("moduleDone") === String(moduleBefore) &&
    modulesOf(outlineData)[moduleBefore]?.done ===
      modulesOf(outlineData)[moduleBefore]?.total
      ? moduleBefore
      : null;

  // Whether the part on screen lets the learner go on. Until the page has
  // said so for this part, a part with a must-watch video is taken to be
  // waiting for it — so a quick second press of Next cannot skip one.
  const said = readiness?.part === part ? readiness.value : null;
  const partReady =
    preview || !page ? true : said ? said.ready : gatesOf(parts[part]).length === 0;
  const waitingHint = !partReady && said && !said.ready ? said.hint : null;

  const earnsCompletion =
    unit.completionCriteria.kind === "PASSED_QUIZ" ||
    unit.completionCriteria.kind === "SUBMITTED";
  // A page is finished by pressing Next on its last part (COR-5 Q2 = A,
  // DECISIONS 323): not by opening it, and not by reaching the end of it.
  const finishesOnNext =
    page !== null && !isComplete && !preview && !earnsCompletion && onLastPart;
  // The course's last lesson, where the button says "Finish lesson".
  const finishesCourse = finishesOnNext && nextId === null;
  // A completion the server refused says why, in the footer, until the next try.
  const refusal = completeUnit.isError ? completeUnit.error.message : null;

  const nextLessonQuery = crossesModule ? `?moduleDone=${String(moduleIndex)}` : "";

  const canGoBack = part > 0 || previousId !== null;
  const goBack = useCallback(() => {
    if (part > 0) goToPart(part - 1);
    else goToLesson(previousId, "?part=last");
  }, [goToLesson, goToPart, part, previousId]);

  /*
   * Finishing this lesson is what opens the next one in a course that opens in
   * order, so while Next is what finishes it, a locked next lesson does not
   * hold it back.
   */
  const canGoOn =
    !unit.isLocked &&
    partReady &&
    !completeUnit.isPending &&
    (!onLastPart || nextId === null || !nextLocked || finishesOnNext);
  const goOn = useCallback(() => {
    if (!onLastPart) {
      goToPart(part + 1);
      return;
    }
    const leave = () => {
      if (nextId === null) {
        exitStage({ toTop: true });
        router.push(courseHome);
        return;
      }
      goToLesson(nextId, nextLessonQuery);
    };
    if (finishesOnNext) finishLesson(leave);
    else leave();
  }, [
    courseHome,
    exitStage,
    finishLesson,
    finishesOnNext,
    goToLesson,
    goToPart,
    nextId,
    nextLessonQuery,
    onLastPart,
    part,
    router,
  ]);

  const stageVideo = stage.video;
  const togglePlay = useCallback(() => {
    if (stageVideo) {
      if (stageVideo.paused) void stageVideo.play();
      else stageVideo.pause();
      return;
    }
    // `hls-video` is a custom element that keeps its <video> in shadow DOM, so
    // a plain "video" selector walks straight past it and the space bar did
    // nothing on the one unit type it was written for. The custom element
    // proxies play/pause/paused, which is all this needs — hence the cast:
    // it is not an HTMLMediaElement, it just behaves like one.
    const media = [...document.querySelectorAll("video, audio, hls-video")]
      .filter((node) => "paused" in node)
      .map((node) => node as unknown as HTMLMediaElement & Element);

    // A part can hold several. The one playing is the one to pause; failing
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
  }, [stageVideo]);

  // The part's first video, from the keyboard; a part without one has none.
  const firstVideoId = current?.blocks.find((block) => block.kind === "VIDEO")?.id;
  const toggleFullScreen = useCallback(() => {
    if (stageMode !== "normal") exitStage();
    else if (firstVideoId) enterStage(firstVideoId);
  }, [enterStage, exitStage, firstVideoId, stageMode]);

  const drawerOpen = contentsOpen || notesOpen;
  const overlayOpen = drawerOpen || shortcutsOpen || completion !== null;
  useHoldBars(staged && overlayOpen);

  // Filling the window is not something the browser has an Escape for. With
  // something open over the video, Escape closes that first.
  useEffect(() => {
    if (stageMode !== "window" || overlayOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") exitStage();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [exitStage, overlayOpen, stageMode]);

  usePlayerShortcuts(
    useMemo(
      () => ({
        // A running quiz owns the footer (DECISIONS 323), so J and K do
        // nothing there: leaving would lose the answers given so far.
        onPrevious: () => {
          if (canGoBack && !ownsFooter) goBack();
        },
        onNext: () => {
          if (canGoOn && !ownsFooter) goOn();
        },
        onTogglePlay: togglePlay,
        onToggleFullScreen: toggleFullScreen,
        onNewNote: () => {
          setContentsOpen(false);
          setNotesOpen(true);
          setNoteFocusSignal((signal) => signal + 1);
        },
        onShowShortcuts: () => {
          setShortcutsOpen(true);
        },
      }),
      [canGoBack, canGoOn, goBack, goOn, ownsFooter, toggleFullScreen, togglePlay],
    ),
    !shortcutsOff && !drawerOpen,
  );

  /*
   * Enough of the video is watched while the bars are hidden: a word about it
   * over the picture, which neither stops the video nor brings the bars back.
   */
  const [pillShown, setPillShown] = useState(false);
  const wasWaiting = useRef(false);
  const { barsShown } = stage;
  useEffect(() => {
    const opened = wasWaiting.current && partReady;
    wasWaiting.current = waitingHint !== null;
    if (opened && staged && !barsShown) setPillShown(true);
  }, [barsShown, partReady, staged, waitingHint]);
  useEffect(() => {
    if (!pillShown) return;
    const timer = window.setTimeout(() => {
      setPillShown(false);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [pillShown]);

  const watchAgain = useCallback(() => {
    if (stageVideo) playFromStart(stageVideo);
  }, [stageVideo]);

  const closeContents = useCallback(() => {
    setContentsOpen(false);
  }, []);
  const closeNotes = useCallback(() => {
    setNotesOpen(false);
  }, []);

  // An instructor's builder is in the instructor area. DECISIONS 216.
  const builderHref = `/${workAreaFor(session.data?.user.role ?? "ADMIN")}/courses/${data.courseId}`;
  const hereLabel =
    partCount > 1
      ? `You are here · part ${String(part + 1)} of ${String(partCount)}`
      : "You are here";

  function renderUnit() {
    if (unit.isLocked || content === null) {
      // DECISIONS 267: the lesson's content is not sent until it opens.
      return (
        <div className="flex flex-1 items-center justify-center px-4 py-12">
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
                  <Link href={courseHome}>See the course</Link>
                </Button>
              )
            }
            secondaryAction={
              unlockAfter ? (
                <Button variant="outline" asChild>
                  <Link href={courseHome}>See the course</Link>
                </Button>
              ) : undefined
            }
          />
        </div>
      );
    }

    if (content.type === "PAGE") {
      return (
        <UnitPage
          content={content}
          parts={parts}
          part={part}
          title={unit.title}
          lessonLabel={lessonLabel}
          estimatedMinutes={unit.estimatedMinutes}
          blockPositions={progress?.blockPositions ?? {}}
          blockWatched={progress?.blockWatched ?? {}}
          seekTo={seekTo}
          alreadyComplete={isComplete}
          preview={preview}
          stagedBlockId={stagedVideo?.id ?? null}
          onPosition={onPosition}
          onGoToPart={goToPart}
          onReadiness={onReadiness}
        />
      );
    }

    const kind = { QUIZ: "Quiz", ASSIGNMENT: "Assignment", SURVEY: "Survey" }[
      content.type
    ];
    let body: ReactNode;

    // A preview attempt would be saved against the person previewing, and a
    // preview hand-in would land in the marking queue.
    if (preview && (content.type === "QUIZ" || content.type === "ASSIGNMENT")) {
      const isQuiz = content.type === "QUIZ";
      body = (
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
    } else if (content.type === "QUIZ") {
      body = (
        <QuizUnit
          quizId={content.quizId}
          unitComplete={isComplete}
          onPassed={onComplete}
          hasNext={nextId !== null}
          courseFinished={courseFinished}
          onContinue={() => {
            if (nextId && !courseFinished) goToLesson(nextId, nextLessonQuery);
            else router.push(courseHome);
          }}
        />
      );
    } else if (content.type === "ASSIGNMENT") {
      body = (
        <AssignmentUnit
          assignmentId={content.assignmentId}
          unitComplete={isComplete}
          onSubmitted={onComplete}
        />
      );
    } else {
      body = (
        <SurveyUnit
          unitId={unit.id}
          content={content}
          unitComplete={isComplete}
          preview={preview}
          onSubmitted={onComplete}
        />
      );
    }

    return (
      <div className="mx-auto flex w-full max-w-260 flex-col gap-6 px-4 pt-8 pb-14 sm:px-8 sm:pt-10">
        <div className="flex flex-col gap-0.5">
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{lessonLabel}</span> · {kind}
          </p>
          <h1
            tabIndex={-1}
            className="font-display text-[clamp(1.5rem,3vw,1.875rem)] leading-tight font-semibold tracking-[-0.01em] text-balance outline-none"
          >
            {unit.title}
          </h1>
        </div>
        {body}
      </div>
    );
  }

  // The must-watch video on this part, and whether it is what Next waits for.
  const gate = gatesOf(current).find((block) => block.kind === "VIDEO");
  const gateOpen = said !== null && (said.ready || !said.here);
  const enoughWatched =
    gate !== undefined &&
    (current?.kind === "video" || staged) &&
    partReady &&
    !isComplete &&
    !preview;

  // What the footer says between its buttons, most pressing first.
  let status: {
    text: string;
    tone: "warn" | "wait" | "done" | "plain";
    alert?: boolean;
  } | null;
  if (unit.isLocked) status = { text: "Locked", tone: "plain" };
  else if (refusal) status = { text: refusal, tone: "warn", alert: true };
  else if (waitingHint) status = { text: waitingHint, tone: "wait" };
  else if (onLastPart && isComplete) status = { text: "Lesson complete", tone: "done" };
  else if (onLastPart && completeUnit.isPending)
    status = { text: "Saving your progress…", tone: "plain" };
  else if (enoughWatched)
    status = {
      text: finishesCourse
        ? "Enough watched: you can finish this lesson"
        : `Enough watched: Next ${finishesOnNext ? "finishes this lesson" : "is open"}`,
      tone: "done",
    };
  else if (finishesOnNext)
    // Not a timer (DECISIONS 273): the learner presses Next when they are done.
    // The words match the button: on the course's last lesson it says
    // "Finish lesson", not "Next".
    status = {
      text: finishesCourse
        ? "Finish lesson when you are done"
        : "Next finishes this lesson",
      tone: "plain",
    };
  else if (earnsCompletion && !isComplete && !preview)
    status = {
      text:
        unit.completionCriteria.kind === "PASSED_QUIZ"
          ? "Pass the quiz to finish this lesson"
          : "Hand your work in to finish this lesson",
      tone: "plain",
    };
  else if (partCount > 1)
    status = { text: `Part ${String(part + 1)} of ${String(partCount)}`, tone: "plain" };
  else status = { text: lessonLabel, tone: "plain" };

  const StatusIcon =
    status.tone === "warn"
      ? Warning
      : status.tone === "wait"
        ? PlayCircle
        : status.tone === "done"
          ? CheckCircle
          : null;

  const nextLabel = !onLastPart
    ? "Next"
    : nextId !== null
      ? "Next lesson"
      : finishesOnNext
        ? "Finish lesson"
        : "Course home";
  const totals = outlineData ? lessonTotals(outlineData) : null;

  // Whether Next stays in full screen: the rule each lesson applies on the way
  // in, asked of the part it will open on.
  const staysOn = (opened: LessonPart | undefined) =>
    stagedVideoIn(opened, stage.blockId) !== null;
  const nextLessonStays = () => {
    if (!nextLesson) return null;
    const nextParts = partsIn(nextLesson.unit);
    return staysOn(nextParts[openingPart(nextLesson, nextParts.length)]);
  };
  const nextPart = parts[part + 1];
  const nextUnit = outlineData?.sections
    .flatMap((section) => section.units)
    .find((entry) => entry.id === nextId);
  let nextStop: NextStop | null = null;
  if (staged && nextPart) {
    nextStop = {
      where: `Part ${String(part + 2)}`,
      title: partTitle(nextPart),
      kind: PART_LABEL[nextPart.kind],
      staysFullScreen: staysOn(nextPart),
    };
  } else if (staged && nextUnit) {
    nextStop = {
      where: `Lesson ${String(index + 2)}`,
      title: nextUnit.title,
      kind: UNIT_TYPE_LABELS[nextUnit.type],
      // A quiz, assignment or survey has no part to open on, locked or not.
      staysFullScreen: isPageUnitType(nextUnit.type) ? nextLessonStays() : false,
    };
  }

  // In the header, and in full screen in the bar over the picture.
  const tools = (
    <>
      {/*
        Every one of these keeps its name when its label goes. The labels
        are hidden below `sm` to fit a phone, and the `aria-label` always
        contains whatever text is on screen at any width, so SC 2.5.3
        holds as the labels come and go.
      */}
      <Button
        variant={contentsOpen ? "secondary" : "ghost"}
        aria-label="Contents"
        aria-expanded={contentsOpen}
        className="px-2.5 font-semibold sm:px-3"
        onClick={() => {
          setNotesOpen(false);
          setContentsOpen(true);
        }}
      >
        <ListBullets weight={ICON_WEIGHT} />
        <span className="hidden sm:inline">Contents</span>
      </Button>
      <Button
        variant={notesOpen ? "secondary" : "ghost"}
        aria-label="Notes"
        aria-expanded={notesOpen}
        className="px-2.5 font-semibold sm:px-3"
        onClick={() => {
          setContentsOpen(false);
          setNotesOpen((open) => !open);
        }}
      >
        <NotePencil weight={ICON_WEIGHT} />
        <span className="hidden sm:inline">Notes</span>
      </Button>
      {/* A visible way in, because the switch that turns the shortcuts
          off lives on this sheet — and reaching it only by pressing "?"
          would strand anyone who had just used it. */}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Keyboard shortcuts"
        className={cn(!staged && "hidden text-muted-foreground sm:inline-flex")}
        onClick={() => {
          setShortcutsOpen(true);
        }}
      >
        <Keyboard weight={ICON_WEIGHT} />
      </Button>
    </>
  );

  return (
    <PlayerFooterProvider slot={footerSlot}>
      <div className="flex min-h-dvh flex-col">
        {staged ? (
          <header
            {...{ [STAGE_BAR]: "" }}
            className={cn(
              STAGE_BAR_CLASS,
              STAGE_BAR_SIDES,
              "top-0 flex min-h-16 items-center gap-3 pt-[env(safe-area-inset-top)]",
            )}
          >
            <p className="shrink-0 text-sm">
              <span className="sm:hidden">
                {index + 1}/{totalUnits}
              </span>
              <span className="max-sm:hidden">
                {lessonLabel} · {partCount > 1 ? `Part ${String(part + 1)} · ` : ""}Video
              </span>
            </p>
            <h1
              title={unit.title}
              className="min-w-0 truncate font-display text-lg font-semibold sm:text-[22px]"
            >
              {unit.title}
            </h1>
            {gate && !gateOpen ? (
              <MustWatchChip block={gate} className="shrink-0 max-lg:hidden" />
            ) : null}
            <div className="ml-auto flex shrink-0 items-center gap-1">{tools}</div>
          </header>
        ) : (
          <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
            {/* The two sides are never narrower than what is in them, so it
                is the middle that gives way on a small screen. */}
            <div className="flex min-h-16 items-center gap-2 px-3 py-2 sm:px-6 md:gap-4">
              <div className="flex flex-1 basis-0">
                <Link
                  href={courseHome}
                  aria-label="Course home"
                  className="inline-flex min-h-11 items-center gap-2 rounded-control px-1 font-semibold hover:text-primary-strong focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <X size={20} weight="bold" aria-hidden className="shrink-0" />
                  <span className="hidden whitespace-nowrap sm:inline">Course home</span>
                </Link>
              </div>

              {preview ? (
                <div className="flex min-w-0 items-center gap-2 text-sm">
                  <span className="shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-foreground">
                    Preview
                  </span>
                  <span className="hidden truncate text-muted-foreground lg:inline">
                    What learners see. Nothing you do here is recorded.
                  </span>
                  <Button variant="ghost" size="sm" asChild className="shrink-0">
                    <Link href={builderHref as never}>
                      <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                      <span className="hidden md:inline">Back to the builder</span>
                      <span className="md:hidden">Builder</span>
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="flex min-w-30 flex-[0_1_32.5rem] flex-col gap-1.5">
                  <p className="truncate text-center text-[13px] text-muted-foreground">
                    {outlineData && moduleIndex >= 0 ? (
                      <span className="font-semibold text-foreground">
                        Module {moduleIndex + 1} of {outlineData.sections.length}
                      </span>
                    ) : null}
                    {outlineData && moduleIndex >= 0 ? " · " : null}
                    {sectionTitle}
                  </p>
                  {outlineData ? (
                    <ModuleBar outline={outlineData} current={moduleIndex} />
                  ) : (
                    <div className="h-1.5 rounded-full bg-muted" aria-hidden />
                  )}
                </div>
              )}

              <div className="flex flex-1 basis-0 items-center justify-end gap-1">
                {tools}
              </div>
            </div>
          </header>
        )}

        <main ref={mainRef} className="flex flex-1 flex-col">
          {bandModule !== null && outlineData && !staged ? (
            <ModuleBand outline={outlineData} finished={bandModule} />
          ) : null}
          {renderUnit()}
        </main>

        {/* Where a lesson's own footer goes. `contents`, so it sticks as this one does. */}
        <div ref={setFooterElement} className="contents" />

        {ownsFooter ? null : (
          <footer
            {...(staged ? { [STAGE_BAR]: "" } : {})}
            className={
              staged
                ? cn(STAGE_BAR_CLASS, STAGE_BAR_SIDES, "bottom-0 h-(--lesson-bar)")
                : "sticky bottom-0 z-20 border-t border-border bg-background/95 backdrop-blur"
            }
          >
            {/*
            One row from sm up: Previous, where the learner is (or what is
            holding them), Next. On a phone the middle takes a row of its own
            above the buttons, because it is the reason Next is greyed out.
            One element either way, so a screen reader hears it once — and
            the same one over a video in full screen, where a long message
            is cut to its one line, on screen only.
          */}
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:flex-nowrap",
                staged
                  ? "pt-2 sm:pt-3"
                  : "mx-auto max-w-300 px-3 py-3 sm:min-h-19 sm:px-6",
              )}
            >
              <Button
                variant="outline"
                size="lg"
                className="px-4 max-[22rem]:px-2.5"
                aria-label={part > 0 ? "Previous part" : "Previous lesson"}
                onClick={goBack}
                disabled={!canGoBack}
              >
                <CaretLeft weight="bold" />
                Previous
              </Button>

              <div className="order-first flex min-w-0 basis-full flex-col items-center gap-1.5 text-center sm:order-none sm:basis-auto">
                {partCount > 1 ? (
                  <div
                    aria-hidden
                    className={cn("flex gap-1.5", staged && "max-sm:hidden")}
                  >
                    {parts.map((entry, partIndex) => (
                      <span
                        key={entry.blocks[0]?.id ?? partIndex}
                        className={cn(
                          "h-1.5 w-7 rounded-full",
                          partIndex <= part ? "bg-primary" : "bg-border",
                        )}
                      />
                    ))}
                  </div>
                ) : null}
                <p
                  id="lesson-status"
                  role={status.alert ? "alert" : "status"}
                  title={staged ? status.text : undefined}
                  className={cn(
                    "flex max-w-full items-center justify-center gap-2 text-sm text-pretty",
                    status.tone === "warn" && "text-warning-foreground",
                    status.tone === "wait" && "text-warning-foreground",
                    status.tone === "done" && "font-semibold text-primary-strong",
                    // Muted is too faint over a bright picture.
                    status.tone === "plain" && !staged && "text-muted-foreground",
                  )}
                >
                  {StatusIcon ? (
                    <StatusIcon
                      size={16}
                      weight={status.tone === "done" ? "fill" : ICON_WEIGHT}
                      aria-hidden
                      className="shrink-0"
                    />
                  ) : unit.isLocked ? (
                    <Lock
                      size={16}
                      weight={ICON_WEIGHT}
                      aria-hidden
                      className="shrink-0"
                    />
                  ) : null}
                  <span className={cn(staged && "truncate")}>{status.text}</span>
                </p>
              </div>

              <Button
                size="lg"
                // Greyed rather than green while it waits: a locked door, not a way on.
                variant={canGoOn ? "default" : "secondary"}
                className={cn(
                  "px-5 font-bold max-[22rem]:px-2.5",
                  !canGoOn && "font-semibold",
                )}
                onClick={goOn}
                disabled={!canGoOn}
                aria-label={canGoOn ? undefined : `${nextLabel}, locked`}
                aria-describedby={canGoOn ? undefined : "lesson-status"}
              >
                {canGoOn ? null : <Lock weight={ICON_WEIGHT} aria-hidden />}
                {nextLabel}
                {canGoOn ? <CaretRight weight="bold" /> : null}
              </Button>
            </div>
          </footer>
        )}

        {staged ? (
          <>
            {pillShown && !stage.barsShown ? (
              // For the eyes only: the status line above has already said it.
              <p
                aria-hidden
                className="fixed top-6 left-1/2 z-20 flex w-max max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-full bg-card px-4 py-2.5 text-sm font-semibold shadow-overlay"
              >
                <CheckCircle size={18} weight="fill" className="text-primary-strong" />
                {finishesCourse
                  ? "Enough watched. You can finish the lesson"
                  : "Enough watched. Next is open"}
              </p>
            ) : null}
            {stage.ended && !completion ? (
              <StageEndPanel
                next={nextStop}
                nextLabel={nextLabel}
                canGoOn={canGoOn}
                reason={status.text}
                onNext={goOn}
                onWatchAgain={watchAgain}
              />
            ) : null}
            <p aria-live="polite" className="sr-only">
              {stage.ended
                ? `Video finished.${nextStop ? ` Next: ${nextStop.title}.` : ""}`
                : null}
            </p>
          </>
        ) : null}

        {contentsOpen ? (
          <Drawer
            side="left"
            label="Contents"
            onClose={closeContents}
            footer={
              <div className="border-t border-border px-5 py-3.5">
                <Link
                  href={courseHome}
                  className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary-strong hover:underline"
                >
                  Go to the course home
                  <CaretRight weight="bold" aria-hidden />
                </Link>
              </div>
            }
          >
            <div className="flex flex-col gap-2 border-b border-border px-5 py-4.5">
              <span className="font-semibold">{courseTitle}</span>
              {totals ? (
                <>
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label={`${courseTitle} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={totals.percent}
                  >
                    <div
                      className="h-1.5 bg-primary"
                      style={{ width: `${String(totals.percent)}%` }}
                    />
                  </div>
                  <span className="text-[13px] text-muted-foreground">
                    {totals.percent}% · {totals.done} of {totals.total} lessons done
                  </span>
                </>
              ) : null}
            </div>
            <div className="flex-1 overflow-y-auto px-3 pt-3 pb-5">
              {outlineData ? (
                <PlayerOutline
                  outline={outlineData}
                  courseSlug={courseSlug}
                  currentUnitId={unitId}
                  hereLabel={hereLabel}
                  onNavigate={(target) => {
                    closeContents();
                    headTo(target);
                  }}
                />
              ) : (
                <div className="space-y-2" aria-busy>
                  {[0, 1, 2, 3, 4].map((row) => (
                    <Skeleton key={row} className="h-12 w-full" />
                  ))}
                </div>
              )}
            </div>
          </Drawer>
        ) : null}

        {notesOpen ? (
          <Drawer side="right" label="Notes" onClose={closeNotes}>
            <div className="min-h-0 flex-1">
              <NotesDrawer
                unitId={unitId}
                currentPosition={timeline ? position : null}
                focusSignal={noteFocusSignal}
              />
            </div>
          </Drawer>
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
            courseSlug={courseSlug}
            open
            onOpenChange={(next) => {
              if (!next) setCompletion(null);
            }}
          />
        ) : null}
      </div>
    </PlayerFooterProvider>
  );
}
