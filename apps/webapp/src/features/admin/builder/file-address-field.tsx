"use client";

import { FileText } from "@phosphor-icons/react/dist/ssr";
import { useFileDetails } from "@corelearn/api-client";
import { fileIdFromUrl, formatFileLimit, type FilePurpose } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { UploadButton } from "@/features/files/upload-button";
import { describeRules, type UploadRules } from "@/lib/check-upload";

/**
 * Where a PDF or audio lesson's file lives: uploaded here, or a link.
 *
 * An uploaded file is shown by its name and size, because its address
 * (`/api/v1/files/01a2…`) tells an author nothing about which file is
 * attached. A link is shown as the link. And the sample a new block starts
 * with is not shown at all — an empty field, so it reads as "nothing chosen
 * yet" rather than as a real address somebody might leave in.
 */
export function FileAddressField({
  id,
  label,
  help,
  value,
  starter,
  purpose,
  rules,
  uploadLabel,
  onChange,
}: {
  id: string;
  label: string;
  /** The line under the label, before the file rules: "Upload the document, …". */
  help: string;
  value: string;
  /** What the block holds until a file is chosen. */
  starter: string;
  purpose: Extract<FilePurpose, "LESSON_PDF" | "LESSON_AUDIO">;
  rules: UploadRules;
  /** The file input's name to assistive technology: "Upload the PDF". */
  uploadLabel: string;
  onChange: (url: string) => void;
}) {
  const uploaded = fileIdFromUrl(value) !== null;
  const details = useFileDetails(value);

  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <p className="pt-1 text-sm text-muted-foreground">
        {help} {describeRules(rules)}.
      </p>

      {uploaded ? (
        <div className="mt-2 flex items-center gap-3 rounded-control border border-border px-3 py-2">
          <FileText
            weight={ICON_WEIGHT}
            aria-hidden
            className="size-5 shrink-0 text-muted-foreground"
          />
          <output id={id} className="min-w-0 flex-1 truncate text-sm">
            {details.data ? (
              <>
                {details.data.fileName}
                <span className="text-muted-foreground">
                  {" "}
                  · {formatSize(details.data.sizeBytes)}
                </span>
              </>
            ) : details.isError ? (
              "An uploaded file"
            ) : (
              <span className="text-muted-foreground">Uploaded file…</span>
            )}
          </output>
          <a
            href={value}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Open
          </a>
        </div>
      ) : (
        <Input
          id={id}
          value={value === starter ? "" : value}
          placeholder="Paste a link, or upload below"
          className="mt-2"
          onChange={(event) => {
            onChange(event.target.value.trim() === "" ? starter : event.target.value);
          }}
        />
      )}

      <div className="flex flex-wrap items-start gap-2 pt-2">
        <UploadButton
          id={`${id}-file`}
          label={uploadLabel}
          params={{ purpose }}
          rules={rules}
          onUploaded={(file) => {
            onChange(file.url);
          }}
        >
          {uploaded ? "Upload a different file" : "Upload a file"}
        </UploadButton>
        {uploaded ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange(starter);
            }}
          >
            Use a link instead
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** 240 KB files read as "240KB"; a tiny one as "812 bytes" rather than "1KB". */
function formatSize(bytes: number): string {
  return bytes < 1024 ? `${String(bytes)} bytes` : formatFileLimit(bytes);
}
