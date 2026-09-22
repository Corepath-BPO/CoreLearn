"use client";

import { useRef, useState } from "react";
import { Trash, UploadSimple } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { LogoPreview } from "@/features/admin/config/logo-preview";
import { LOGO_ACCEPT, readLogoFile } from "@/lib/read-logo-file";

/**
 * Choosing a logo: a file from this machine, or an address it already lives at.
 *
 * Both are real. An organisation whose logo is on its own CDN wants to point
 * at it, because then it stays current on its own; one without wants to hand
 * over a file. Offering only the second is what this screen used to do, and
 * it asked an administrator to go and find somewhere to host a PNG first.
 *
 * An uploaded file never appears in the address box. In phase 1 it *is* the
 * value — a data URL forty thousand characters long — and putting that in a
 * text input would be a field nobody can read, edit or select out of. So the
 * two states are shown as two different things, which is what they are.
 */
export function LogoField({
  value,
  valid,
  onChange,
}: {
  value: string;
  valid: boolean;
  onChange: (next: string) => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const uploaded = value.startsWith("data:");
  const preview = valid && value.trim().length > 0 ? value : null;

  async function take(file: File | undefined) {
    if (!file) return;

    setReading(true);
    const result = await readLogoFile(file);
    setReading(false);

    if (!result.ok) {
      setProblem(result.reason);
      return;
    }
    setProblem(null);
    onChange(result.dataUrl);
  }

  return (
    <div>
      <Label htmlFor={uploaded ? "tenant-logo-file" : "tenant-logo"}>Logo</Label>
      <p className="max-w-reading pt-1 pb-2 text-sm text-pretty text-muted-foreground">
        Shown in the header, on certificates and on the sign-in screen, in place of the
        CoreLearn mark. Leave it blank to use ours.
      </p>

      {uploaded ? (
        <p className="pb-2 text-sm">
          A file you uploaded.{" "}
          <span className="text-muted-foreground">
            It is stored with your settings until the API can keep files of its own.
          </span>
        </p>
      ) : (
        <Input
          id="tenant-logo"
          value={value}
          className="font-mono"
          placeholder="https://…/logo.svg"
          aria-invalid={!valid}
          aria-describedby="tenant-logo-help"
          onChange={(event) => {
            setProblem(null);
            onChange(event.target.value);
          }}
        />
      )}

      <div className="flex flex-wrap items-center gap-2 pt-2">
        {/*
          A real file input, labelled and clicked through a ref rather than
          hidden behind a styled span: the native control is the one that
          already works with a keyboard, with a screen reader, and with the
          file-drop that browsers give it for free.
        */}
        <Label htmlFor="tenant-logo-file" className="sr-only">
          {uploaded ? "Replace the logo" : "Upload a logo"}
        </Label>
        <input
          ref={fileInput}
          id="tenant-logo-file"
          type="file"
          accept={LOGO_ACCEPT}
          className="sr-only"
          onChange={(event) => {
            void take(event.target.files?.[0]);
            // Cleared so choosing the same file twice still fires a change,
            // which is what happens after somebody fixes it and tries again.
            event.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={reading}
          onClick={() => {
            fileInput.current?.click();
          }}
        >
          <UploadSimple weight={ICON_WEIGHT} aria-hidden />
          {reading ? "Reading…" : uploaded ? "Replace the file" : "Upload a file"}
        </Button>

        {value.trim().length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => {
              setProblem(null);
              onChange("");
            }}
          >
            <Trash weight={ICON_WEIGHT} aria-hidden />
            Remove
          </Button>
        ) : null}
      </div>

      {problem !== null ? (
        <p role="alert" className="pt-1.5 text-sm text-destructive">
          {problem}
        </p>
      ) : !valid ? (
        <p role="alert" className="pt-1.5 text-sm text-destructive">
          A web address, or blank for none.
        </p>
      ) : (
        <p
          id="tenant-logo-help"
          className="max-w-reading pt-1.5 text-sm text-pretty text-muted-foreground"
        >
          {/*
            Two states, two sentences. Offering "or paste an address" while
            the address box is not on screen is advice about a control
            somebody cannot see.
          */}
          {uploaded
            ? "PNG, JPEG, SVG or WebP, under 256KB. Remove it to go back to pointing at an address instead."
            : "PNG, JPEG, SVG or WebP, under 256KB. Or paste an address, which keeps itself current when you change the file behind it."}
        </p>
      )}

      <LogoPreview url={preview} />
    </div>
  );
}
