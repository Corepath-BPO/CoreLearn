import { z } from "zod";

import {
  AssetPathSchema,
  IdSchema,
  IsoDateTimeSchema,
  SlugSchema,
  UrlSchema,
} from "./primitives";
import {
  CompletionRuleSchema,
  CourseStatusSchema,
  CourseVisibilitySchema,
  UnitTypeSchema,
} from "./enums";

/**
 * Course, section and unit.
 *
 * Unit content is a discriminated union on `type` rather than a bag of
 * optional fields, so a VIDEO unit cannot be constructed without a playback
 * URL and a TEXT unit cannot carry a duration it does not have.
 */

/**
 * Where a video lesson's video comes from, read off its address.
 *
 * Derived rather than stored: the address already says it, every lesson made
 * before this keeps working unchanged, and there is no second field to fall
 * out of step with the first. See docs/DECISIONS.md 199.
 *
 * - UPLOAD: a file uploaded here (`/api/v1/files/…`).
 * - FILE: a video file somewhere else, by its extension.
 * - HLS: a streaming manifest (`.m3u8`), as from Mux or Cloudflare Stream.
 * - YOUTUBE, VIMEO: a page on either; played inside the lesson's own player,
 *   so progress and completion count just the same.
 */
export type VideoSource =
  | { kind: "UPLOAD" | "FILE" | "HLS"; url: string }
  | { kind: "YOUTUBE" | "VIMEO"; url: string; id: string };

const YOUTUBE =
  /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i;
const VIMEO =
  /^https?:\/\/(?:www\.)?(?:vimeo\.com\/(?:video\/)?|player\.vimeo\.com\/video\/)(\d{6,12})(?:\/([0-9a-f]{6,20}))?(?:[?#/]|$)/i;
const VIMEO_HASH = /[?&]h=([0-9a-f]{6,20})/i;

/** The address without its query or fragment, for reading an extension off. */
function pathOf(url: string): string {
  return url.split(/[?#]/, 1)[0]?.toLowerCase() ?? "";
}

/** What kind of video this address is, or null for one a lesson cannot play. */
export function videoSourceOf(url: string): VideoSource | null {
  const address = url.trim();
  if (address.startsWith("/api/v1/files/")) return { kind: "UPLOAD", url: address };

  const youtube = YOUTUBE.exec(address);
  if (youtube?.[1]) {
    // One shape for the player, whichever of the five it was pasted as.
    return {
      kind: "YOUTUBE",
      id: youtube[1],
      url: `https://www.youtube.com/watch?v=${youtube[1]}`,
    };
  }

  const vimeo = VIMEO.exec(address);
  if (vimeo?.[1]) {
    // An unlisted video carries a hash, in the path or as ?h=, without which
    // Vimeo refuses to play it.
    const hash = vimeo[2] ?? VIMEO_HASH.exec(address)?.[1];
    return {
      kind: "VIMEO",
      id: vimeo[1],
      url: `https://vimeo.com/${vimeo[1]}${hash ? `/${hash}` : ""}`,
    };
  }

  if (!/^https?:\/\/\S+$/i.test(address) && !address.startsWith("/")) return null;

  const path = pathOf(address);
  if (path.endsWith(".m3u8")) return { kind: "HLS", url: address };
  if (/\.(mp4|m4v|webm|mov)$/.test(path)) return { kind: "FILE", url: address };
  return null;
}

/**
 * A new course's summary until somebody writes one. The publish check treats a
 * course still carrying it as having none, and the builder shows its summary
 * box empty rather than seeming already filled in.
 */
export const COURSE_SUMMARY_PLACEHOLDER =
  "Add a summary so people know what this covers.";

/**
 * What a new video lesson points at until somebody chooses its video. The
 * publish check treats a lesson still on it as unfinished.
 */
export const VIDEO_PLACEHOLDER_URL =
  "https://media.corelearn.test/placeholder/index.m3u8";

/** Why an address cannot be a video lesson, for the person who pasted it. */
export const UNPLAYABLE_VIDEO_MESSAGE =
  "That address is not a video a lesson can play. Use a YouTube or Vimeo link, or a link that ends in .mp4, .webm or .m3u8 — or upload the file.";

export const VideoContentSchema = z.object({
  type: z.literal("VIDEO"),
  /**
   * An uploaded file, a video file or HLS manifest elsewhere, or a YouTube or
   * Vimeo page — see videoSourceOf. Checked when a lesson is saved rather
   * than here, so a lesson stored before a source stopped being accepted
   * still loads, and says what is wrong in the builder.
   */
  playbackUrl: AssetPathSchema,
  durationSeconds: z.number().int().positive(),
  /** WebVTT, uploaded or linked. YouTube and Vimeo bring their own. */
  captionsUrl: AssetPathSchema.nullable(),
  transcript: z
    .array(
      z.object({
        startSeconds: z.number().nonnegative(),
        text: z.string().min(1),
      }),
    )
    .nullable(),
});

export const TextContentSchema = z.object({
  type: z.literal("TEXT"),
  html: z.string().min(1),
});

export const PdfContentSchema = z.object({
  type: z.literal("PDF"),
  fileUrl: AssetPathSchema,
  pageCount: z.number().int().positive(),
  downloadable: z.boolean(),
});

export const EmbedContentSchema = z.object({
  type: z.literal("EMBED"),
  embedUrl: UrlSchema,
  /** Rendered in a sandboxed iframe at this aspect ratio. */
  aspectRatio: z.enum(["16/9", "4/3", "1/1"]),
});

export const AudioContentSchema = z.object({
  type: z.literal("AUDIO"),
  fileUrl: AssetPathSchema,
  durationSeconds: z.number().int().positive(),
  transcript: z.string().nullable(),
});

export const QuizContentSchema = z.object({
  type: z.literal("QUIZ"),
  quizId: IdSchema,
});

export const AssignmentContentSchema = z.object({
  type: z.literal("ASSIGNMENT"),
  assignmentId: IdSchema,
});

export type VideoContent = z.infer<typeof VideoContentSchema>;
export type TextContent = z.infer<typeof TextContentSchema>;
export type PdfContent = z.infer<typeof PdfContentSchema>;
export type EmbedContent = z.infer<typeof EmbedContentSchema>;
export type AudioContent = z.infer<typeof AudioContentSchema>;
export type QuizContent = z.infer<typeof QuizContentSchema>;
export type AssignmentContent = z.infer<typeof AssignmentContentSchema>;

export const UnitContentSchema = z.discriminatedUnion("type", [
  VideoContentSchema,
  TextContentSchema,
  PdfContentSchema,
  EmbedContentSchema,
  AudioContentSchema,
  QuizContentSchema,
  AssignmentContentSchema,
]);
export type UnitContent = z.infer<typeof UnitContentSchema>;

/**
 * What counts as finishing a unit. Also a union, because "watch 90%" and
 * "passed the quiz" are not the same kind of rule and the player has to branch
 * on them anyway.
 */
export const CompletionCriteriaSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("WATCH_PERCENT"),
    percent: z.number().int().min(1).max(100),
  }),
  z.object({ kind: z.literal("REACHED_END") }),
  z.object({ kind: z.literal("PASSED_QUIZ") }),
  z.object({ kind: z.literal("SUBMITTED") }),
  z.object({ kind: z.literal("MANUAL") }),
]);
export type CompletionCriteria = z.infer<typeof CompletionCriteriaSchema>;

export const UnitSchema = z.object({
  id: IdSchema,
  sectionId: IdSchema,
  title: z.string().min(1),
  order: z.number().int().nonnegative(),
  type: UnitTypeSchema,
  estimatedMinutes: z.number().int().positive(),
  content: UnitContentSchema,
  completionCriteria: CompletionCriteriaSchema,
  /** Derived from prerequisites, never stored. */
  isLocked: z.boolean(),
});
export type Unit = z.infer<typeof UnitSchema>;

export const SectionSchema = z.object({
  id: IdSchema,
  courseId: IdSchema,
  title: z.string().min(1),
  order: z.number().int().nonnegative(),
  units: z.array(UnitSchema),
});
export type Section = z.infer<typeof SectionSchema>;

/**
 * Categories a new organisation is offered before it has any of its own.
 * Suggestions only: a category is free text, and an organisation's own show
 * up beside these as soon as it uses them.
 */
export const SUGGESTED_COURSE_CATEGORIES = [
  "Compliance",
  "Health and safety",
  "Onboarding",
  "Customer service",
  "Leadership",
  "Product knowledge",
  "Sales",
  "Technical skills",
  "Wellbeing",
] as const;

export const CourseSchema = z.object({
  id: IdSchema,
  tenantId: IdSchema,
  title: z.string().min(1),
  slug: SlugSchema,
  summary: z.string().min(1),
  /** Rich text, stored as HTML. */
  description: z.string(),
  /** A web address, or an uploaded image: `/api/v1/files/<id>`. */
  coverImageUrl: AssetPathSchema.nullable(),
  category: z.string().min(1),
  status: CourseStatusSchema,
  visibility: CourseVisibilitySchema,
  /** Auto-summed from unit estimates; never entered by hand. */
  estimatedMinutes: z.number().int().nonnegative(),
  instructorIds: z.array(IdSchema),
  prerequisiteCourseIds: z.array(IdSchema),
  completionRule: CompletionRuleSchema,
  certificateTemplateId: IdSchema.nullable(),
  /** Days after enrolment that the course falls due. Null means no due date. */
  dueInDays: z.number().int().positive().nullable(),
  unitCount: z.number().int().nonnegative(),
  updatedAt: IsoDateTimeSchema,
  createdAt: IsoDateTimeSchema,
});
export type Course = z.infer<typeof CourseSchema>;

/** A course with its outline, as the course overview and player need it. */
export const CourseDetailSchema = CourseSchema.extend({
  sections: z.array(SectionSchema),
});
export type CourseDetail = z.infer<typeof CourseDetailSchema>;

/** List rows never carry the outline; it is the expensive part. */
export const CourseSummarySchema = CourseSchema.pick({
  id: true,
  title: true,
  slug: true,
  summary: true,
  coverImageUrl: true,
  category: true,
  status: true,
  visibility: true,
  estimatedMinutes: true,
  unitCount: true,
  certificateTemplateId: true,
  updatedAt: true,
});
export type CourseSummary = z.infer<typeof CourseSummarySchema>;
