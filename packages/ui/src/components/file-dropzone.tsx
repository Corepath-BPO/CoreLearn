"use client";

import { useId, useRef, useState } from "react";
import { FileArrowUp, X } from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

export type FileDropzoneProps = {
  onFilesSelected: (files: File[]) => void;
  /** e.g. ".pdf,.docx" or "image/*". */
  accept?: string;
  multiple?: boolean;
  /** Human-readable hint: "PDF or Word, up to 10 MB". */
  hint?: string;
  label?: string;
  /** Files already chosen, so the caller owns the list. */
  files?: readonly File[];
  onRemoveFile?: (index: number) => void;
  disabled?: boolean;
  error?: string;
  className?: string;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${String(Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * File dropzone for assignment submissions and CSV import.
 *
 * Dragging is an enhancement, not the mechanism: the whole thing is a real
 * file input with a visible label, so it works by keyboard and on touch where
 * there is nothing to drag from.
 */
export function FileDropzone({
  onFilesSelected,
  accept,
  multiple = false,
  hint,
  label = "Choose a file or drag it here",
  files = [],
  onRemoveFile,
  disabled = false,
  error,
  className,
}: FileDropzoneProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    onFilesSelected(Array.from(list));
  }

  return (
    <div className={cn("w-full", className)}>
      <div
        onDragOver={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(false);
          handleFiles(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed px-6 py-10 text-center transition-colors duration-150",
          dragging ? "border-primary bg-primary-soft" : "border-input bg-muted/40",
          error && "border-destructive",
          disabled && "opacity-60",
        )}
      >
        <FileArrowUp
          size={28}
          weight={ICON_WEIGHT}
          aria-hidden
          className="text-muted-foreground"
        />

        <label
          htmlFor={inputId}
          className={cn(
            "cursor-pointer rounded-control font-medium text-primary-strong underline-offset-4 hover:underline",
            disabled && "cursor-not-allowed",
          )}
        >
          {label}
        </label>

        {hint ? (
          <p id={hintId} className="text-xs text-muted-foreground">
            {hint}
          </p>
        ) : null}

        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="sr-only"
          disabled={disabled}
          multiple={multiple}
          aria-describedby={cn(hint && hintId, error && errorId) || undefined}
          aria-invalid={error ? true : undefined}
          {...(accept ? { accept } : {})}
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {error ? (
        <p id={errorId} className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {files.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${String(index)}`}
              className="flex items-center gap-3 rounded-control border border-border bg-card px-3 py-2"
            >
              <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {formatBytes(file.size)}
              </span>
              {onRemoveFile ? (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveFile(index);
                  }}
                  aria-label={`Remove ${file.name}`}
                  className="shrink-0 rounded-control p-1 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
                >
                  <X size={14} weight={ICON_WEIGHT} aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
