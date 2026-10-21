"use client";

import { useState } from "react";
import { FILE_RULES, type EmbedContent, type UnitContent } from "@corelearn/contracts";

import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { RichTextEditor } from "@corelearn/ui/components/rich-text-editor";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";

import { UploadButton } from "@/features/files/upload-button";
import { describeRules } from "@/lib/check-upload";

/**
 * The fields that differ per unit type.
 *
 * One component with a switch rather than seven files: the union has seven
 * members and the editor for each is two or three fields, so splitting them
 * would scatter the same shape across seven places and make the exhaustiveness
 * check — which is what guarantees a new unit type cannot be added without an
 * editor — impossible to see.
 *
 * Content is edited as a whole object and handed back on every keystroke. The
 * drawer above holds it until Save, so nothing is written per character.
 */
export function UnitContentEditor({
  content,
  onChange,
}: {
  content: UnitContent;
  onChange: (next: UnitContent) => void;
}) {
  switch (content.type) {
    case "TEXT":
      return (
        <div>
          {/*
            A span rather than a <label>: the editing surface is a
            contenteditable div, and `for` only binds to form controls, so an
            association here would silently be none at all. The editor carries
            the same words as its accessible name instead.
          */}
          <span className="text-sm leading-none font-medium">Lesson text</span>
          <p className="pt-1 pb-2 text-sm text-muted-foreground">
            Headings, lists and quotes. Pasted formatting is kept where it maps onto one
            of those and dropped where it does not.
          </p>
          <RichTextEditor
            label="Lesson text"
            content={content.html}
            placeholder="Write the lesson."
            onChange={(html) => {
              onChange({ ...content, html });
            }}
          />
        </div>
      );

    case "VIDEO":
      return (
        <div className="space-y-4">
          <div>
            <Label htmlFor="unit-playback">Playback URL</Label>
            <Input
              id="unit-playback"
              value={content.playbackUrl}
              className="mt-2"
              placeholder="https://…/index.m3u8"
              onChange={(event) => {
                onChange({ ...content, playbackUrl: event.target.value });
              }}
            />
            <p className="pt-1.5 text-sm text-muted-foreground">
              An HLS manifest. Phase 2 signs these; for now paste one directly.
            </p>
          </div>
          <SecondsField
            id="unit-duration"
            label="Length"
            value={content.durationSeconds}
            onChange={(durationSeconds) => {
              onChange({ ...content, durationSeconds });
            }}
          />
          <div>
            <Label htmlFor="unit-captions">Captions URL</Label>
            <Input
              id="unit-captions"
              value={content.captionsUrl ?? ""}
              className="mt-2"
              placeholder="Leave blank if there are none yet"
              onChange={(event) => {
                onChange({
                  ...content,
                  captionsUrl:
                    event.target.value.trim() === "" ? null : event.target.value,
                });
              }}
            />
            <p className="pt-1.5 text-sm text-muted-foreground">
              A video without captions is a video some of your people cannot take.
            </p>
          </div>
        </div>
      );

    case "AUDIO":
      return (
        <div className="space-y-4">
          <div>
            <Label htmlFor="unit-audio">Audio file</Label>
            <p className="pt-1 text-sm text-muted-foreground">
              Upload a recording, or paste where it already lives.{" "}
              {describeRules(FILE_RULES.LESSON_AUDIO)}.
            </p>
            <Input
              id="unit-audio"
              value={content.fileUrl}
              className="mt-2"
              onChange={(event) => {
                onChange({ ...content, fileUrl: event.target.value });
              }}
            />
            <div className="pt-2">
              <UploadButton
                id="unit-audio-file"
                label="Upload the audio file"
                params={{ purpose: "LESSON_AUDIO" }}
                rules={FILE_RULES.LESSON_AUDIO}
                onUploaded={(file) => {
                  onChange({ ...content, fileUrl: file.url });
                }}
              />
            </div>
          </div>
          <SecondsField
            id="unit-audio-duration"
            label="Length"
            value={content.durationSeconds}
            onChange={(durationSeconds) => {
              onChange({ ...content, durationSeconds });
            }}
          />
          <div>
            <Label htmlFor="unit-audio-transcript">Transcript</Label>
            <Textarea
              id="unit-audio-transcript"
              rows={6}
              value={content.transcript ?? ""}
              className="mt-2"
              placeholder="Paste the transcript"
              onChange={(event) => {
                onChange({
                  ...content,
                  transcript:
                    event.target.value.trim() === "" ? null : event.target.value,
                });
              }}
            />
          </div>
        </div>
      );

    case "PDF":
      return (
        <div className="space-y-4">
          <div>
            <Label htmlFor="unit-pdf">File</Label>
            <p className="pt-1 text-sm text-muted-foreground">
              Upload the document, or paste where it already lives.{" "}
              {describeRules(FILE_RULES.LESSON_PDF)}.
            </p>
            <Input
              id="unit-pdf"
              value={content.fileUrl}
              className="mt-2"
              onChange={(event) => {
                onChange({ ...content, fileUrl: event.target.value });
              }}
            />
            <div className="pt-2">
              <UploadButton
                id="unit-pdf-file"
                label="Upload the PDF"
                params={{ purpose: "LESSON_PDF" }}
                rules={FILE_RULES.LESSON_PDF}
                onUploaded={(file) => {
                  onChange({ ...content, fileUrl: file.url });
                }}
              />
            </div>
          </div>
          <div className="max-w-40">
            <Label htmlFor="unit-pages">Pages</Label>
            <Input
              id="unit-pages"
              type="number"
              min={1}
              value={content.pageCount}
              className="mt-2"
              onChange={(event) => {
                onChange({
                  ...content,
                  pageCount: Math.max(1, Number(event.target.value) || 1),
                });
              }}
            />
          </div>
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={content.downloadable}
              className="size-4 accent-[var(--primary)]"
              onChange={(event) => {
                onChange({ ...content, downloadable: event.target.checked });
              }}
            />
            <span>Learners can download it</span>
          </label>
        </div>
      );

    case "EMBED":
      return (
        <div className="space-y-4">
          <div>
            <Label htmlFor="unit-embed">Page URL</Label>
            <Input
              id="unit-embed"
              value={content.embedUrl}
              className="mt-2"
              onChange={(event) => {
                onChange({ ...content, embedUrl: event.target.value });
              }}
            />
            <p className="pt-1.5 text-sm text-muted-foreground">
              Shown in a sandboxed frame. Pages that refuse to be framed will not load —
              check it before publishing.
            </p>
          </div>
          <div className="max-w-40">
            <Label htmlFor="unit-aspect">Shape</Label>
            <Select
              value={content.aspectRatio}
              onValueChange={(value) => {
                onChange({
                  ...content,
                  aspectRatio: value as EmbedContent["aspectRatio"],
                });
              }}
            >
              <SelectTrigger id="unit-aspect" className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="16/9">Widescreen</SelectItem>
                <SelectItem value="4/3">4 by 3</SelectItem>
                <SelectItem value="1/1">Square</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      );

    case "QUIZ":
    case "ASSIGNMENT":
      // Both live in their own records, edited on their own screens — there is
      // nothing on the unit itself to change.
      return null;
  }
}

/** Seconds stored, minutes and seconds typed. */
function SecondsField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (seconds: number) => void;
}) {
  const [minutes, setMinutes] = useState(String(Math.floor(value / 60)));
  const [seconds, setSeconds] = useState(String(value % 60));

  function commit(nextMinutes: string, nextSeconds: string) {
    const total = (Number(nextMinutes) || 0) * 60 + (Number(nextSeconds) || 0);
    onChange(Math.max(1, total));
  }

  return (
    <fieldset>
      <legend className="pb-2 text-sm font-medium">{label}</legend>
      <div className="flex items-end gap-3">
        <div className="max-w-24">
          <Label htmlFor={`${id}-min`} className="text-xs text-muted-foreground">
            Minutes
          </Label>
          <Input
            id={`${id}-min`}
            type="number"
            min={0}
            value={minutes}
            className="mt-1"
            onChange={(event) => {
              setMinutes(event.target.value);
              commit(event.target.value, seconds);
            }}
          />
        </div>
        <div className="max-w-24">
          <Label htmlFor={`${id}-sec`} className="text-xs text-muted-foreground">
            Seconds
          </Label>
          <Input
            id={`${id}-sec`}
            type="number"
            min={0}
            max={59}
            value={seconds}
            className="mt-1"
            onChange={(event) => {
              setSeconds(event.target.value);
              commit(minutes, event.target.value);
            }}
          />
        </div>
      </div>
    </fieldset>
  );
}
