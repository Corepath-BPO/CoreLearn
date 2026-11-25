"use client";

import { useState } from "react";
import { DownloadSimple, Paperclip } from "@phosphor-icons/react/dist/ssr";
import {
  useAssignment,
  useGradeSubmission,
  useGradingQueue,
  useMarkQuizAnswer,
  useMarkingQueue,
  useUsers,
} from "@corelearn/api-client";
import { toId, type GradingQueueItem, type PendingAnswer } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@corelearn/ui/components/sheet";
import { AllCaughtUpIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatRelativeDay } from "@corelearn/ui/lib/format";

import { HomeError } from "@/features/home/home-error";
import { SubmissionTimeline } from "@/features/assignment/submission-timeline";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${String(Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Marking one submission.
 *
 * "Send it back" and "Mark it" are two buttons rather than a toggle next to
 * one, because they are different decisions with different consequences for
 * the learner, and a radio you can leave on the wrong setting is how work gets
 * failed by accident.
 */
function GradeSheet({
  submission,
  learnerName,
  onClose,
}: {
  submission: GradingQueueItem;
  learnerName: string;
  onClose: () => void;
}) {
  const grade = useGradeSubmission();
  // The brief, so the marker reads the work against what was asked.
  const assignment = useAssignment(submission.assignmentId);
  const [score, setScore] = useState(String(submission.grade ?? 80));
  const [feedback, setFeedback] = useState("");

  const value = Math.min(100, Math.max(0, Number(score) || 0));
  const canSubmit = feedback.trim().length > 0;

  function send(requestRevision: boolean) {
    if (!canSubmit) return;
    grade.mutate(
      {
        submissionId: toId(submission.id),
        grade: value,
        feedback: feedback.trim(),
        requestRevision,
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Mark this work</SheetTitle>
          <SheetDescription>
            {learnerName} · {submission.assignmentTitle} in {submission.courseTitle} ·
            handed in {formatRelativeDay(new Date(submission.submittedAt))}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 pb-4">
          {assignment.data ? (
            <details className="rounded-card border border-border bg-muted p-4">
              <summary className="cursor-pointer font-medium">The brief</summary>
              <p className="max-w-reading pt-2 text-sm text-pretty whitespace-pre-line text-muted-foreground">
                {assignment.data.instructions}
              </p>
            </details>
          ) : null}
          <section className="rounded-card border border-border bg-card p-4">
            <h3 className="pb-2 font-medium">What they sent</h3>
            {submission.text !== null && submission.text.length > 0 ? (
              <p className="max-w-reading text-pretty whitespace-pre-wrap">
                {submission.text}
              </p>
            ) : (
              <p className="text-muted-foreground">No written answer.</p>
            )}

            {submission.files.length > 0 ? (
              <ul className="space-y-2 pt-3">
                {submission.files.map((file) => (
                  <li key={file.id}>
                    <a
                      href={file.url}
                      download={file.fileName}
                      className="flex items-center gap-3 rounded-control border border-border px-3 py-2 text-sm transition-colors duration-150 hover:bg-muted"
                    >
                      <Paperclip size={16} weight={ICON_WEIGHT} aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{file.fileName}</span>
                      <span className="text-muted-foreground">
                        {formatBytes(file.sizeBytes)}
                      </span>
                      <DownloadSimple size={16} weight={ICON_WEIGHT} aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <div className="max-w-32">
            <Label htmlFor="grade-score">Score</Label>
            <div className="mt-2 flex items-center gap-2">
              <Input
                id="grade-score"
                type="number"
                min={0}
                max={100}
                value={score}
                onChange={(event) => {
                  setScore(event.target.value);
                }}
              />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
          </div>

          <div>
            <Label htmlFor="grade-feedback">Feedback</Label>
            <p className="pt-1 pb-2 text-sm text-pretty text-muted-foreground">
              This is the part they read. Say what worked before what did not.
            </p>
            <Textarea
              id="grade-feedback"
              rows={5}
              value={feedback}
              onChange={(event) => {
                setFeedback(event.target.value);
              }}
            />
            {!canSubmit ? (
              <p className="pt-1.5 text-sm text-muted-foreground">
                A mark with no words is a number nobody can act on.
              </p>
            ) : null}
          </div>

          {grade.error ? (
            <p role="alert" className="text-sm text-destructive">
              {grade.error.message}
            </p>
          ) : null}

          <SubmissionTimeline events={submission.history} viewer="marker" />
        </div>

        <div className="mt-auto flex flex-wrap gap-2 border-t border-border p-4">
          <Button
            disabled={!canSubmit || grade.isPending}
            onClick={() => {
              send(false);
            }}
          >
            {grade.isPending ? "Saving…" : "Mark it"}
          </Button>
          <Button
            variant="outline"
            disabled={!canSubmit || grade.isPending}
            onClick={() => {
              send(true);
            }}
          >
            Send it back
          </Button>
          <Button variant="ghost" onClick={onClose} className="ml-auto">
            Cancel
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Marking one written quiz answer.
 *
 * Points rather than a percentage, because that is the unit the author wrote
 * the question in, and because the attempt's percentage is worked out from
 * every question once none are left waiting — a marker typing 70% here would
 * be guessing at arithmetic that is not theirs to do.
 *
 * The sample answer sits beside the learner's, not behind a disclosure: it is
 * the thing you compare against, and hiding it is how two markers end up
 * applying two standards.
 */
function MarkAnswerSheet({
  pending,
  learnerName,
  onClose,
}: {
  pending: PendingAnswer;
  learnerName: string;
  onClose: () => void;
}) {
  const mark = useMarkQuizAnswer();
  // Empty, not pre-filled: a box that already says 10 out of 10 is a box an
  // inattentive marker submits, and the same argument in reverse rules out
  // defaulting to zero. The mark has to be typed.
  const [points, setPoints] = useState("");
  const [comment, setComment] = useState("");

  const value = Math.min(pending.pointsAvailable, Math.max(0, Number(points) || 0));
  const scored = points.trim().length > 0 && Number.isFinite(Number(points));
  const canSubmit = scored && comment.trim().length > 0;

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Mark this answer</SheetTitle>
          <SheetDescription>
            {learnerName} · {pending.quizTitle} · answered{" "}
            {formatRelativeDay(new Date(pending.submittedAt))}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 pb-4">
          <section>
            <h3 className="pb-2 font-medium">The question</h3>
            <p className="max-w-reading text-pretty text-muted-foreground">
              {pending.prompt}
            </p>
          </section>

          <section className="rounded-card border border-border bg-card p-4">
            <h3 className="pb-2 font-medium">What they wrote</h3>
            <p className="max-w-reading text-pretty whitespace-pre-wrap">
              {pending.answerText}
            </p>
          </section>

          {pending.sampleAnswer !== null ? (
            <section className="rounded-card border border-border bg-muted p-4">
              <h3 className="pb-2 font-medium">What the author had in mind</h3>
              <p className="max-w-reading text-pretty whitespace-pre-wrap text-muted-foreground">
                {pending.sampleAnswer}
              </p>
            </section>
          ) : null}

          <div className="max-w-40">
            <Label htmlFor="mark-points">Points</Label>
            <div className="mt-2 flex items-center gap-2">
              <Input
                id="mark-points"
                type="number"
                min={0}
                max={pending.pointsAvailable}
                value={points}
                onChange={(event) => {
                  setPoints(event.target.value);
                }}
              />
              <span className="text-sm whitespace-nowrap text-muted-foreground">
                of {pending.pointsAvailable}
              </span>
            </div>
          </div>

          <div>
            <Label htmlFor="mark-comment">Why</Label>
            <p className="pt-1 pb-2 text-sm text-pretty text-muted-foreground">
              Shown against this question when they look at their result.
            </p>
            <Textarea
              id="mark-comment"
              rows={4}
              value={comment}
              onChange={(event) => {
                setComment(event.target.value);
              }}
            />
            {comment.trim().length === 0 ? (
              <p className="pt-1.5 text-sm text-muted-foreground">
                A mark with no words is a number nobody can act on.
              </p>
            ) : null}
          </div>

          {mark.error ? (
            <p role="alert" className="text-sm text-destructive">
              {mark.error.message}
            </p>
          ) : null}

          <p className="max-w-reading text-sm text-pretty text-muted-foreground">
            The quiz is scored again over every question once nothing on this attempt is
            waiting, so the mark you give counts towards whether they passed.
          </p>
        </div>

        <div className="mt-auto flex flex-wrap gap-2 border-t border-border p-4">
          <Button
            disabled={!canSubmit || mark.isPending}
            onClick={() => {
              if (!canSubmit) return;
              mark.mutate(
                {
                  attemptId: toId(pending.attemptId),
                  questionId: toId(pending.questionId),
                  pointsAwarded: value,
                  comment: comment.trim(),
                },
                { onSuccess: onClose },
              );
            }}
          >
            {mark.isPending ? "Saving…" : "Give it the mark"}
          </Button>
          <Button variant="ghost" onClick={onClose} className="ml-auto">
            Cancel
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * The grading queue.
 *
 * Assignments and written quiz answers in one list. They are different records
 * behind the glass, but to the person doing the marking they are one job with
 * one question — what is still waiting — and splitting them across two screens
 * would mean checking both to answer it.
 *
 * Oldest first, deliberately: somebody has been waiting since the top of the
 * list, and a queue sorted newest-first quietly starves them.
 */
export function AdminGrading() {
  const queue = useGradingQueue();
  const answers = useMarkingQueue();
  const users = useUsers({ limit: 100 });
  const [marking, setMarking] = useState<GradingQueueItem | null>(null);
  const [reading, setReading] = useState<PendingAnswer | null>(null);

  const nameOf = (userId: string) => {
    const person = (users.data?.items ?? []).find((user) => user.id === userId);
    return person ? `${person.firstName} ${person.lastName}` : "Unknown";
  };

  if (queue.isPending || answers.isPending) {
    return (
      <>
        <PageHeader title="Grading" description="Work waiting for a person to read it." />
        <div className="space-y-3 pt-6" aria-busy>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-24 w-full rounded-card" />
          ))}
        </div>
      </>
    );
  }

  const failure = queue.error ?? answers.error;
  if (failure) {
    return (
      <>
        <PageHeader title="Grading" />
        <HomeError
          error={failure}
          onRetry={() => {
            void queue.refetch();
            void answers.refetch();
          }}
          title="The queue could not load"
        />
      </>
    );
  }

  /**
   * The two kinds of waiting work, interleaved by when they arrived.
   *
   * Tagged rather than merged into one shape: the sheets behind them need
   * different fields, and a union the compiler checks is safer than a row
   * type with half its properties nullable.
   */
  const items: (
    | { kind: "SUBMISSION"; at: string; submission: GradingQueueItem }
    | { kind: "ANSWER"; at: string; answer: PendingAnswer }
  )[] = [
    ...(queue.data?.items ?? []).map(
      (submission) =>
        ({ kind: "SUBMISSION", at: submission.submittedAt, submission }) as const,
    ),
    ...(answers.data?.items ?? []).map(
      (answer) => ({ kind: "ANSWER", at: answer.submittedAt, answer }) as const,
    ),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  return (
    <>
      <PageHeader
        title="Grading"
        description="Work waiting for a person to read it."
        actions={
          items.length > 0 ? (
            <Badge variant="secondary">
              {items.length === 1 ? "1 waiting" : `${String(items.length)} waiting`}
            </Badge>
          ) : undefined
        }
      />

      {items.length === 0 ? (
        <EmptyState
          illustration={<AllCaughtUpIllustration />}
          title="Nothing to mark"
          body="Everything handed in has been read. New submissions land here as they arrive."
        />
      ) : (
        <ul className="space-y-3 pt-6">
          {items.map((row) =>
            row.kind === "SUBMISSION" ? (
              <li key={row.submission.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-4 rounded-card border border-border bg-card p-4 text-left transition-colors duration-150 hover:border-input"
                  onClick={() => {
                    setMarking(row.submission);
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{nameOf(row.submission.userId)}</p>
                    <p className="truncate pt-0.5 text-sm text-muted-foreground">
                      {row.submission.text ??
                        `${String(row.submission.files.length)} file(s)`}
                    </p>
                    <p className="pt-1 text-xs text-muted-foreground">
                      {row.submission.assignmentTitle} · {row.submission.courseTitle} ·
                      handed in {formatRelativeDay(new Date(row.submission.submittedAt))}
                      {row.submission.history.length > 1
                        ? ` · attempt ${String(
                            row.submission.history.filter((e) => e.kind === "SUBMITTED")
                              .length,
                          )}`
                        : ""}
                    </p>
                  </div>
                  {row.submission.files.length > 0 ? (
                    <Badge variant="outline">
                      <Paperclip weight={ICON_WEIGHT} aria-hidden />
                      {row.submission.files.length}
                    </Badge>
                  ) : null}
                </button>
              </li>
            ) : (
              <li key={`${row.answer.attemptId}_${row.answer.questionId}`}>
                <button
                  type="button"
                  className="flex w-full items-center gap-4 rounded-card border border-border bg-card p-4 text-left transition-colors duration-150 hover:border-input"
                  onClick={() => {
                    setReading(row.answer);
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{nameOf(row.answer.userId)}</p>
                    <p className="truncate pt-0.5 text-sm text-muted-foreground">
                      {row.answer.answerText}
                    </p>
                    <p className="pt-1 text-xs text-muted-foreground">
                      Written answer · {row.answer.courseTitle} · answered{" "}
                      {formatRelativeDay(new Date(row.answer.submittedAt))}
                    </p>
                  </div>
                  <Badge variant="outline">{row.answer.pointsAvailable} pts</Badge>
                </button>
              </li>
            ),
          )}
        </ul>
      )}

      {marking ? (
        <GradeSheet
          key={marking.id}
          submission={marking}
          learnerName={nameOf(marking.userId)}
          onClose={() => {
            setMarking(null);
          }}
        />
      ) : null}

      {reading ? (
        <MarkAnswerSheet
          key={`${reading.attemptId}_${reading.questionId}`}
          pending={reading}
          learnerName={nameOf(reading.userId)}
          onClose={() => {
            setReading(null);
          }}
        />
      ) : null}
    </>
  );
}
