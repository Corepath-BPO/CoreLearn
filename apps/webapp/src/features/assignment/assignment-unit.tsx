"use client";

import { useRef, useState } from "react";
import {
  ArrowUUpLeft,
  CheckCircle,
  DownloadSimple,
  Hourglass,
  Paperclip,
} from "@phosphor-icons/react/dist/ssr";
import {
  useAssignment,
  useMySubmission,
  useSubmitAssignment,
  useUploadFile,
} from "@corelearn/api-client";
import {
  submissionRules,
  toId,
  type Assignment,
  type Id,
  type StoredFile,
  type Submission,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { FileDropzone } from "@corelearn/ui/components/file-dropzone";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import { ErrorIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { SubmissionTimeline } from "@/features/assignment/submission-timeline";
import { acceptFor, checkUpload, describeRules } from "@/lib/check-upload";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${String(Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function AssignmentSkeleton() {
  return (
    <div className="max-w-2xl space-y-4" aria-busy>
      <Skeleton className="h-7 w-1/2" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-36 w-full rounded-card" />
      <Skeleton className="h-11 w-36" />
    </div>
  );
}

/** What was handed in, once it is with the trainer. */
function SubmittedWork({ submission }: { submission: Submission }) {
  return (
    <div className="space-y-4 rounded-card border border-border bg-card p-5">
      <h3 className="font-medium">What you sent</h3>

      {submission.text !== null && submission.text.length > 0 ? (
        <p className="max-w-reading text-pretty whitespace-pre-wrap">{submission.text}</p>
      ) : null}

      {submission.files.length > 0 ? (
        <ul className="space-y-2">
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
    </div>
  );
}

/** The current verdict, stated in words before any colour carries it. */
function StatusPanel({ submission }: { submission: Submission }) {
  const { status } = submission;

  return (
    <div
      className={cn(
        "flex items-start gap-4 rounded-card border p-5",
        status === "GRADED"
          ? "border-primary bg-primary-soft"
          : status === "NEEDS_REVISION"
            ? "border-warning-foreground/30 bg-warning-soft"
            : "border-border bg-muted",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 shrink-0",
          status === "GRADED"
            ? "text-primary-strong"
            : status === "NEEDS_REVISION"
              ? "text-warning-foreground"
              : "text-muted-foreground",
        )}
      >
        {status === "GRADED" ? (
          <CheckCircle size={22} weight="fill" />
        ) : status === "NEEDS_REVISION" ? (
          <ArrowUUpLeft size={22} weight={ICON_WEIGHT} />
        ) : (
          <Hourglass size={22} weight={ICON_WEIGHT} />
        )}
      </span>

      <div className="min-w-0 space-y-1">
        <p className="font-medium">
          {status === "GRADED"
            ? submission.grade !== null
              ? `Marked — ${String(submission.grade)}%`
              : "Marked"
            : status === "NEEDS_REVISION"
              ? "Sent back for another go"
              : "With your trainer"}
        </p>
        <p className="max-w-reading text-pretty">
          {status === "GRADED"
            ? (submission.feedback ?? "No notes were left with the mark.")
            : status === "NEEDS_REVISION"
              ? (submission.feedback ??
                "Have another look and send it again when you are ready.")
              : "Nothing to do for now. You will get a notification when it has been read."}
        </p>
      </div>
    </div>
  );
}

/** The form, used both for a first submission and for a resubmission. */
function SubmissionForm({
  assignment,
  resubmitting,
  onCancel,
  onSubmit,
  submitting,
  error,
}: {
  assignment: Assignment;
  resubmitting: boolean;
  onCancel: (() => void) | null;
  onSubmit: (input: { text: string | null; fileIds: Id[] }) => void;
  submitting: boolean;
  error: Error | null;
}) {
  const upload = useUploadFile();
  const nextKey = useRef(0);
  const [text, setText] = useState("");
  /*
   * Each file goes up the moment it is chosen, so by the time somebody has
   * finished writing, the hand-in is one small request. `stored` is null while
   * it is still on its way.
   */
  const [attached, setAttached] = useState<
    { key: number; file: File; stored: StoredFile | null }[]
  >([]);
  const [fileError, setFileError] = useState<string | null>(null);

  const rules = submissionRules(assignment);
  const uploading = attached.some((item) => item.stored === null);
  const hasText = assignment.allowText && text.trim().length > 0;
  const hasFiles = assignment.allowFiles && attached.length > 0;
  const canSubmit = (hasText || hasFiles) && !uploading;

  function acceptFiles(incoming: File[]) {
    setFileError(null);

    for (const file of incoming) {
      const refusal = checkUpload(file, rules);
      if (refusal !== null) {
        setFileError(`${file.name}: ${refusal}`);
        continue;
      }

      const key = nextKey.current++;
      setAttached((current) => [...current, { key, file, stored: null }]);

      // mutateAsync rather than mutate: with several files in flight, mutate's
      // own callbacks only fire for the last one.
      upload
        .mutateAsync({
          params: { purpose: "SUBMISSION", assignmentId: assignment.id },
          file,
        })
        .then((stored) => {
          setAttached((current) =>
            current.map((item) => (item.key === key ? { ...item, stored } : item)),
          );
        })
        .catch((error: unknown) => {
          setAttached((current) => current.filter((item) => item.key !== key));
          setFileError(
            `${file.name}: ${error instanceof Error ? error.message : "It could not be uploaded."}`,
          );
        });
    }
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSubmit) return;
        onSubmit({
          text: hasText ? text.trim() : null,
          fileIds: attached.flatMap((item) => (item.stored ? [item.stored.id] : [])),
        });
      }}
    >
      {assignment.allowText ? (
        <div>
          <Label htmlFor="submission-text">Your answer</Label>
          <Textarea
            id="submission-text"
            value={text}
            rows={8}
            className="mt-2"
            placeholder="Write your answer here"
            onChange={(event) => {
              setText(event.target.value);
            }}
          />
        </div>
      ) : null}

      {assignment.allowFiles ? (
        <div>
          <Label htmlFor="submission-files" className="pb-2">
            Attachments
          </Label>
          <FileDropzone
            multiple
            accept={acceptFor(rules)}
            hint={describeRules(rules)}
            files={attached.map((item) => item.file)}
            error={fileError ?? undefined}
            onFilesSelected={acceptFiles}
            onRemoveFile={(index) => {
              setAttached((current) => current.filter((_, at) => at !== index));
            }}
          />
          <p aria-live="polite" className="pt-2 text-sm text-muted-foreground">
            {uploading ? "Uploading…" : ""}
          </p>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={!canSubmit || submitting}>
          {submitting ? "Sending…" : resubmitting ? "Send it again" : "Hand it in"}
        </Button>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        {!canSubmit ? (
          <p className="text-sm text-muted-foreground">
            {uploading
              ? "Wait for the upload to finish."
              : assignment.allowText && assignment.allowFiles
                ? "Write something or attach a file first."
                : assignment.allowText
                  ? "Write something first."
                  : "Attach a file first."}
          </p>
        ) : null}
      </div>
    </form>
  );
}

/**
 * An assignment unit: the brief, what you sent, and what came back.
 *
 * Against the API, attached files are uploaded to storage and come back from
 * it. The mock has no storage, so it keeps the name and size and stands in a
 * bundled PDF for the download.
 */
export function AssignmentUnit({
  assignmentId,
  unitComplete,
  onSubmitted,
}: {
  assignmentId: string;
  unitComplete: boolean;
  onSubmitted: () => void;
}) {
  const assignment = useAssignment(assignmentId);
  const submission = useMySubmission(assignmentId);
  const submit = useSubmitAssignment(assignmentId);
  const [redoing, setRedoing] = useState(false);

  if (assignment.isPending || submission.isPending) return <AssignmentSkeleton />;

  if (assignment.error || !assignment.data) {
    return (
      <EmptyState
        illustration={<ErrorIllustration />}
        title="This assignment could not load"
        body={assignment.error?.message ?? "The assignment is missing."}
        action={<Button onClick={() => void assignment.refetch()}>Try again</Button>}
      />
    );
  }

  const data = assignment.data;
  const mine = submission.data ?? null;
  const showForm = mine === null || redoing;

  function send(input: { text: string | null; fileIds: Id[] }) {
    submit.mutate(
      {
        assignmentId: toId(assignmentId),
        text: input.text,
        fileIds: input.fileIds,
      },
      {
        onSuccess: () => {
          setRedoing(false);
          if (!unitComplete) onSubmitted();
        },
      },
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-card border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          {/* Not the title again — the player has already said it. */}
          <h2 className="font-display text-lg">The brief</h2>
          <DueBadge
            due={data.dueAt === null ? null : new Date(data.dueAt)}
            completed={mine !== null && mine.status !== "NEEDS_REVISION"}
          />
        </div>
        {/* Plain text as the author wrote it, paragraphs and all. DECISIONS 235. */}
        <p className="max-w-reading text-pretty whitespace-pre-line text-muted-foreground">
          {data.instructions}
        </p>
      </div>

      {mine !== null ? <StatusPanel submission={mine} /> : null}

      {showForm ? (
        <SubmissionForm
          assignment={data}
          resubmitting={mine !== null}
          submitting={submit.isPending}
          error={submit.error}
          onSubmit={send}
          onCancel={
            redoing
              ? () => {
                  setRedoing(false);
                }
              : null
          }
        />
      ) : (
        <>
          <SubmittedWork submission={mine} />
          {mine.status === "NEEDS_REVISION" ? (
            <Button
              size="lg"
              onClick={() => {
                setRedoing(true);
              }}
            >
              Have another go
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => {
                setRedoing(true);
              }}
            >
              Replace what you sent
            </Button>
          )}
        </>
      )}

      {mine !== null ? <SubmissionTimeline events={mine.history} /> : null}
    </div>
  );
}
