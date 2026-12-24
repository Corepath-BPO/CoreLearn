"use client";

import { useEffect, useRef, useState } from "react";
import { UploadSimple } from "@phosphor-icons/react/dist/ssr";
import { useUploadFile } from "@corelearn/api-client";
import { type StoredFile, type UploadFileParams } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Label } from "@corelearn/ui/components/label";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { useReportUpload } from "@/features/files/uploads-in-progress";
import { acceptFor, checkUpload, type UploadRules } from "@/lib/check-upload";

/**
 * A button that uploads one file and hands back its address.
 *
 * A real file input, labelled and clicked through a ref rather than hidden
 * behind a styled span: the native control already works with a keyboard,
 * with a screen reader, and with the file-drop browsers give it for free.
 *
 * The upload starts the moment a file is chosen. The form around it saves
 * the address when it saves anything else, which is what keeps a form's one
 * Save button meaning what it says — and the form is told while an upload is
 * running (`useReportUpload`), so it can hold Save and leaving until the
 * address exists.
 *
 * The address is handed to the `onUploaded` of the latest render, not the one
 * from when the file was chosen: a video takes minutes, and a callback from
 * then would write the form as it was then over everything typed since.
 * `mutateAsync` rather than `mutate`'s callbacks, which TanStack Query drops
 * once the component that called it has re-rendered away from them.
 */
export function UploadButton({
  id,
  label,
  params,
  rules,
  onUploaded,
  children = "Upload a file",
  showProgress = false,
}: {
  /** For the input, so a page can hold several of these. */
  id: string;
  /** What the file input is called to assistive technology: "Upload a logo". */
  label: string;
  params: UploadFileParams;
  rules: UploadRules;
  onUploaded: (file: StoredFile) => void;
  children?: React.ReactNode;
  /**
   * Shows how far the upload has got, with a way to stop it. For large files,
   * a video above all, where "Uploading…" can last minutes.
   */
  showProgress?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<AbortController | null>(null);
  const upload = useUploadFile();
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [size, setSize] = useState(0);

  useReportUpload(upload.isPending);

  const latestOnUploaded = useRef(onUploaded);
  useEffect(() => {
    latestOnUploaded.current = onUploaded;
  });
  // Nothing to hand an address to once this control has gone.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function take(file: File | undefined) {
    if (!file) return;

    const refusal = checkUpload(file, rules);
    if (refusal !== null) {
      setProblem(refusal);
      return;
    }

    setProblem(null);
    setProgress(0);
    setSize(file.size);
    cancel.current = showProgress ? new AbortController() : null;
    upload
      .mutateAsync({
        params,
        file,
        ...(showProgress
          ? { onProgress: setProgress, signal: cancel.current?.signal }
          : {}),
      })
      .then(
        (stored) => {
          if (mounted.current) latestOnUploaded.current(stored);
        },
        (error: unknown) => {
          // Stopped on purpose: nothing went wrong, so nothing to say.
          if (!(error instanceof Error) || error.name === "AbortError") return;
          if (mounted.current) setProblem(error.message);
        },
      );
  }

  return (
    <div>
      <Label htmlFor={id} className="sr-only">
        {label}
      </Label>
      <input
        ref={input}
        id={id}
        type="file"
        accept={acceptFor(rules)}
        className="sr-only"
        onChange={(event) => {
          take(event.target.files?.[0]);
          // Cleared so choosing the same file twice still fires a change,
          // which is what happens after somebody fixes it and tries again.
          event.target.value = "";
        }}
      />
      {showProgress && upload.isPending ? (
        <div className="flex items-center gap-3">
          <ProgressBar
            size="sm"
            value={Math.round(progress * 100)}
            label="Upload progress"
            className="min-w-0 flex-1"
          />
          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
            {progress >= 1
              ? "Finishing…"
              : `${formatBytes(progress * size)} of ${formatBytes(size)}`}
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
          size="sm"
          disabled={upload.isPending}
          onClick={() => {
            input.current?.click();
          }}
        >
          <UploadSimple weight={ICON_WEIGHT} aria-hidden />
          {upload.isPending ? "Uploading…" : children}
        </Button>
      )}
      {problem !== null ? (
        <p role="alert" className="pt-1.5 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** `52428800` → "50 MB"; `1610612736` → "1.5 GB". */
function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${String(Math.round(mb))} MB`;
}
