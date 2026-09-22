"use client";

import { useState } from "react";
import { DownloadSimple, Paperclip } from "@phosphor-icons/react/dist/ssr";
import {
  useGradeSubmission,
  useGradingQueue,
  useUsers,
} from "@corelearn/api-client";
import { toId, type Submission } from "@corelearn/contracts";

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
  submission: Submission;
  learnerName: string;
  onClose: () => void;
}) {
  const grade = useGradeSubmission();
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
            {learnerName} · handed in {formatRelativeDay(new Date(submission.submittedAt))}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 pb-4">
          <section className="rounded-card border border-border bg-card p-4">
            <h3 className="pb-2 font-medium">What they sent</h3>
            {submission.text !== null && submission.text.length > 0 ? (
              <p className="max-w-reading whitespace-pre-wrap text-pretty">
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

          <SubmissionTimeline events={submission.history} />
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
 * The grading queue.
 *
 * Oldest first, deliberately: somebody has been waiting since the top of the
 * list, and a queue sorted newest-first quietly starves them.
 */
export function AdminGrading() {
  const queue = useGradingQueue();
  const users = useUsers({ limit: 200 });
  const [marking, setMarking] = useState<Submission | null>(null);

  const nameOf = (userId: string) => {
    const person = (users.data?.items ?? []).find((user) => user.id === userId);
    return person ? `${person.firstName} ${person.lastName}` : "Unknown";
  };

  if (queue.isPending) {
    return (
      <>
        <PageHeader title="Grading" description="Work waiting for a person to read it." />
        <div className="max-w-2xl space-y-2" aria-busy>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-24 w-full rounded-card" />
          ))}
        </div>
      </>
    );
  }

  if (queue.error) {
    return (
      <>
        <PageHeader title="Grading" />
        <HomeError
          error={queue.error}
          onRetry={() => void queue.refetch()}
          title="The queue could not load"
        />
      </>
    );
  }

  const items = [...(queue.data?.items ?? [])].sort(
    (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime(),
  );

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
        <ul className="max-w-2xl space-y-3">
          {items.map((submission) => (
            <li key={submission.id}>
              <button
                type="button"
                className="flex w-full items-center gap-4 rounded-card border border-border bg-card p-4 text-left transition-colors duration-150 hover:border-input"
                onClick={() => {
                  setMarking(submission);
                }}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{nameOf(submission.userId)}</p>
                  <p className="truncate pt-0.5 text-sm text-muted-foreground">
                    {submission.text ?? `${String(submission.files.length)} file(s)`}
                  </p>
                  <p className="pt-1 text-xs text-muted-foreground">
                    Handed in {formatRelativeDay(new Date(submission.submittedAt))}
                    {submission.history.length > 1
                      ? ` · attempt ${String(
                          submission.history.filter((e) => e.kind === "SUBMITTED").length,
                        )}`
                      : ""}
                  </p>
                </div>
                {submission.files.length > 0 ? (
                  <Badge variant="outline">
                    <Paperclip weight={ICON_WEIGHT} aria-hidden />
                    {submission.files.length}
                  </Badge>
                ) : null}
              </button>
            </li>
          ))}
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
    </>
  );
}
