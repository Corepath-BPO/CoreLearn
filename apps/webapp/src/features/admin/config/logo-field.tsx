"use client";

import { Trash } from "@phosphor-icons/react/dist/ssr";
import { FILE_RULES, fileIdFromUrl, formatFileLimit } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { LogoPreview } from "@/features/admin/config/logo-preview";
import { UploadButton } from "@/features/files/upload-button";

/**
 * Choosing a logo: a file from this machine, or an address it already lives at.
 *
 * Both are real. An organisation whose logo is on its own CDN wants to point
 * at it, because then it stays current on its own; one without wants to hand
 * over a file. Offering only the second is what this screen used to do, and
 * it asked an administrator to go and find somewhere to host a PNG first.
 *
 * An uploaded file never appears in the address box. Its address means
 * nothing to anybody — `/api/v1/files/` and a uuid — and a logo saved before
 * there was storage is a data URL forty thousand characters long. So the two
 * states are shown as two different things, which is what they are.
 */
export function LogoField({
  id,
  label,
  purpose,
  description,
  value,
  valid,
  onChange,
  square = false,
}: {
  /** Prefix for the two controls, so a page can hold more than one of these. */
  id: string;
  label: string;
  purpose: "LOGO" | "MARK";
  description: string;
  value: string;
  valid: boolean;
  onChange: (next: string) => void;
  /** Warn when the picture is not roughly square. Advisory, never blocking. */
  square?: boolean;
}) {
  const uploaded = value.startsWith("data:") || fileIdFromUrl(value) !== null;
  const preview = valid && value.trim().length > 0 ? value : null;
  const limits = `PNG, JPEG, SVG or WebP, up to ${formatFileLimit(FILE_RULES[purpose].maxBytes)}.`;

  return (
    <div>
      <Label htmlFor={uploaded ? `${id}-file` : id}>{label}</Label>
      <p className="max-w-reading pt-1 pb-2 text-sm text-pretty text-muted-foreground">
        {description}
      </p>

      {uploaded ? (
        <p className="pb-2 text-sm">A file you uploaded.</p>
      ) : (
        <Input
          id={id}
          value={value}
          className="font-mono"
          placeholder="https://…/logo.svg"
          aria-invalid={!valid}
          aria-describedby={`${id}-help`}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}

      <div className="flex flex-wrap items-start gap-2 pt-2">
        <UploadButton
          id={`${id}-file`}
          label={
            uploaded
              ? `Replace the ${label.toLowerCase()}`
              : `Upload a ${label.toLowerCase()}`
          }
          params={{ purpose }}
          rules={FILE_RULES[purpose]}
          onUploaded={(file) => {
            onChange(file.url);
          }}
        >
          {uploaded ? "Replace the file" : "Upload a file"}
        </UploadButton>

        {value.trim().length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => {
              onChange("");
            }}
          >
            <Trash weight={ICON_WEIGHT} aria-hidden />
            Remove
          </Button>
        ) : null}
      </div>

      {!valid ? (
        <p role="alert" className="pt-1.5 text-sm text-destructive">
          A web address, or blank for none.
        </p>
      ) : (
        <p
          id={`${id}-help`}
          className="max-w-reading pt-1.5 text-sm text-pretty text-muted-foreground"
        >
          {/*
            Two states, two sentences. Offering "or paste an address" while
            the address box is not on screen is advice about a control
            somebody cannot see.
          */}
          {uploaded
            ? `${limits} Remove it to go back to pointing at an address instead.`
            : `${limits} Or paste an address, which keeps itself current when you change the file behind it.`}
        </p>
      )}

      <LogoPreview url={preview} square={square} />
    </div>
  );
}
