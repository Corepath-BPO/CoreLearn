"use client";

import { useCallback, useRef, useState } from "react";
import { CheckCircle, LinkSimple, UploadSimple } from "@phosphor-icons/react/dist/ssr";
import {
  FILE_RULES,
  UNPLAYABLE_VIDEO_MESSAGE,
  VIDEO_PLACEHOLDER_URL,
  videoSourceOf,
  type VideoBlock,
  type VideoSource,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { lengthFromPreview } from "@/features/admin/builder/video-length";
import { UploadButton } from "@/features/files/upload-button";
import { VideoPlayer } from "@/features/player/video-player";
import { describeRules } from "@/lib/check-upload";

const SOURCE_NAMES: Record<VideoSource["kind"], string> = {
  UPLOAD: "Uploaded video",
  FILE: "Video file",
  HLS: "Streaming video (HLS)",
  YOUTUBE: "YouTube video",
  VIMEO: "Vimeo video",
};

type Mode = "upload" | "link";

/**
 * A video block's video: uploaded here, or linked from YouTube, Vimeo or
 * anywhere that serves a video file or a stream — then shown in the same
 * player learners get, which also fills in the length of a video added here.
 * DECISIONS 199, 282.
 *
 * `idPrefix` keeps two video blocks on one page from sharing field ids.
 */
export function VideoContentEditor({
  content,
  idPrefix,
  onChange,
  durationField,
  linkFirst = false,
  focusOnMount = false,
}: {
  content: VideoBlock;
  idPrefix: string;
  onChange: (next: VideoBlock) => void;
  /** The length field, which the preview fills in once it knows. */
  durationField: (refresh: number) => React.ReactNode;
  /**
   * A video with nothing in it yet opens on "Use a link", and keeps its length
   * and captions out of sight until it has a video: the one-page editor, where
   * pasting a link is the whole of adding one.
   */
  linkFirst?: boolean;
  /** Puts the cursor in the link field as it mounts. */
  focusOnMount?: boolean;
}) {
  const unset = content.playbackUrl === VIDEO_PLACEHOLDER_URL;
  const source = unset ? null : videoSourceOf(content.playbackUrl);

  const [mode, setMode] = useState<Mode>(
    source === null
      ? linkFirst
        ? "link"
        : "upload"
      : source.kind === "UPLOAD"
        ? "upload"
        : "link",
  );
  // What is typed, which may not be a video yet; the lesson only takes it once
  // it is one.
  const [link, setLink] = useState(
    unset || source?.kind === "UPLOAD" ? "" : content.playbackUrl,
  );
  // Bumped when the preview fills the length in, so the field shows it.
  const [lengthRead, setLengthRead] = useState(0);

  // A half-typed link is not a mistake yet: the problem shows once the author
  // leaves the field (or opens a lesson that already has a bad link), and from
  // then on updates as they type, so fixing it clears it at once.
  const [linkChecked, setLinkChecked] = useState(link.trim() !== "");

  const typed = link.trim() === "" ? null : videoSourceOf(link);
  const linkProblem =
    linkChecked && link.trim() !== "" && (typed === null || typed.kind === "UPLOAD")
      ? UNPLAYABLE_VIDEO_MESSAGE
      : null;

  // The video whose length the preview leaves alone: the one the lesson was
  // opened with, then each new one once its length has been read.
  const settledUrl = useRef<string | null>(unset ? null : content.playbackUrl);

  const onDuration = useCallback(
    (seconds: number) => {
      const whole = lengthFromPreview(seconds, content, settledUrl.current);
      settledUrl.current = content.playbackUrl;
      if (whole === null) return;
      onChange({ ...content, durationSeconds: whole });
      setLengthRead((n) => n + 1);
    },
    [content, onChange],
  );

  const ownCaptions = source?.kind === "YOUTUBE" || source?.kind === "VIMEO";

  return (
    <div className="space-y-5">
      <div>
        {/* On the page the block already says Video above this. */}
        {linkFirst ? null : (
          <p aria-hidden className="pb-2 text-sm font-medium">
            Video
          </p>
        )}
        <SegmentedControl<Mode>
          label="Where the video comes from"
          options={[
            { value: "upload", label: "Upload a file" },
            { value: "link", label: "Use a link" },
          ]}
          value={mode}
          onValueChange={setMode}
        />
      </div>

      {mode === "upload" ? (
        <div className="space-y-2">
          {source?.kind === "UPLOAD" ? (
            <p className="flex items-center gap-2 text-sm">
              <CheckCircle
                weight="fill"
                aria-hidden
                className="shrink-0 text-primary-strong"
              />
              A video is uploaded. Upload another to replace it.
            </p>
          ) : null}
          <UploadButton
            id={`${idPrefix}-video-file`}
            label="Upload the video"
            params={{ purpose: "LESSON_VIDEO" }}
            rules={FILE_RULES.LESSON_VIDEO}
            showProgress
            onUploaded={(file) => {
              onChange({ ...content, playbackUrl: file.url });
            }}
          >
            {source?.kind === "UPLOAD" ? "Replace the video" : "Upload a video"}
          </UploadButton>
          <p className="max-w-reading text-sm text-pretty text-muted-foreground">
            {describeRules(FILE_RULES.LESSON_VIDEO)}. It plays exactly as uploaded, so
            export it as MP4 (H.264), which every browser plays. Keep this open until it
            has finished.
          </p>
        </div>
      ) : (
        <div>
          <Label htmlFor={`${idPrefix}-video-link`}>Video link</Label>
          <div className="relative mt-2">
            <LinkSimple
              size={16}
              weight={ICON_WEIGHT}
              aria-hidden
              className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id={`${idPrefix}-video-link`}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- only for a video the author has just added, which is where they meant to be.
              autoFocus={focusOnMount}
              value={link}
              className="pl-9"
              placeholder="https://www.youtube.com/watch?v=…"
              aria-invalid={linkProblem !== null}
              aria-describedby={`${idPrefix}-video-link-help`}
              onBlur={() => {
                setLinkChecked(true);
              }}
              onChange={(event) => {
                setLink(event.target.value);
                // What is typed, as it is when it is no video: Save then
                // refuses it with the reason, rather than quietly keeping the
                // last link that worked.
                // Emptied, it goes back to having no video.
                const typedNow = event.target.value.trim();
                const next = videoSourceOf(typedNow);
                onChange({
                  ...content,
                  playbackUrl:
                    typedNow === ""
                      ? VIDEO_PLACEHOLDER_URL
                      : next !== null && next.kind !== "UPLOAD"
                        ? next.url
                        : typedNow,
                });
              }}
            />
          </div>
          {linkProblem ? (
            <p role="alert" className="pt-1.5 text-sm text-destructive">
              {linkProblem}
            </p>
          ) : typed ? (
            <p className="flex items-center gap-1.5 pt-1.5 text-sm text-muted-foreground">
              <CheckCircle
                weight="fill"
                aria-hidden
                className="shrink-0 text-primary-strong"
              />
              {SOURCE_NAMES[typed.kind]}
            </p>
          ) : null}
          <p
            id={`${idPrefix}-video-link-help`}
            className="max-w-reading pt-1.5 text-sm text-pretty text-muted-foreground"
          >
            YouTube or Vimeo, including unlisted videos, or a direct link to an .mp4,
            .webm or .m3u8 file. Private videos will not play for your people.
          </p>
        </div>
      )}

      {source ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Preview</p>
          <VideoPlayer
            source={source}
            captionsUrl={content.captionsUrl}
            onDuration={onDuration}
          />
          <p className="text-sm text-muted-foreground">
            {SOURCE_NAMES[source.kind]}, in the player your people will use.
          </p>
        </div>
      ) : (
        <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-card border border-dashed border-border text-center text-sm text-muted-foreground">
          <UploadSimple size={24} weight={ICON_WEIGHT} aria-hidden />
          No video yet. Upload one or paste a link, and it plays here.
        </div>
      )}

      {linkFirst && !source ? null : durationField(lengthRead)}

      {linkFirst && !source ? null : ownCaptions ? (
        <p className="max-w-reading text-sm text-pretty text-muted-foreground">
          Captions come from {source.kind === "YOUTUBE" ? "YouTube" : "Vimeo"}: add them
          there and they show in the player.
        </p>
      ) : (
        <div>
          <Label htmlFor={`${idPrefix}-captions`}>Captions</Label>
          <p className="max-w-reading pt-1 text-sm text-pretty text-muted-foreground">
            A WebVTT file (.vtt). A video without captions is a video some of your people
            cannot take.
          </p>
          <Input
            id={`${idPrefix}-captions`}
            value={content.captionsUrl ?? ""}
            className="mt-2"
            placeholder="Upload a file, or paste where it lives"
            onChange={(event) => {
              onChange({
                ...content,
                captionsUrl: event.target.value.trim() === "" ? null : event.target.value,
              });
            }}
          />
          <div className="flex flex-wrap items-start gap-2 pt-2">
            <UploadButton
              id={`${idPrefix}-captions-file`}
              label="Upload the captions"
              params={{ purpose: "LESSON_CAPTIONS" }}
              rules={FILE_RULES.LESSON_CAPTIONS}
              onUploaded={(file) => {
                onChange({ ...content, captionsUrl: file.url });
              }}
            >
              Upload captions
            </UploadButton>
            {content.captionsUrl !== null ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange({ ...content, captionsUrl: null });
                }}
              >
                Remove
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
