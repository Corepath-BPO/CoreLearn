"use client";

import { useRef, useState } from "react";
import { UploadSimple } from "@phosphor-icons/react/dist/ssr";
import { useUploadFile } from "@corelearn/api-client";
import { type StoredFile, type UploadFileParams } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Label } from "@corelearn/ui/components/label";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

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
 * Save button meaning what it says.
 */
export function UploadButton({
  id,
  label,
  params,
  rules,
  onUploaded,
  children = "Upload a file",
}: {
  /** For the input, so a page can hold several of these. */
  id: string;
  /** What the file input is called to assistive technology: "Upload a logo". */
  label: string;
  params: UploadFileParams;
  rules: UploadRules;
  onUploaded: (file: StoredFile) => void;
  children?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadFile();
  const [problem, setProblem] = useState<string | null>(null);

  function take(file: File | undefined) {
    if (!file) return;

    const refusal = checkUpload(file, rules);
    if (refusal !== null) {
      setProblem(refusal);
      return;
    }

    setProblem(null);
    upload.mutate(
      { params, file },
      {
        onSuccess: onUploaded,
        onError: (error) => {
          setProblem(error.message);
        },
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
      {problem !== null ? (
        <p role="alert" className="pt-1.5 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
