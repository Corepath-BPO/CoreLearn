import { z } from "zod";

import { AssetPathSchema, IdSchema, IsoDateTimeSchema, SlugSchema } from "./primitives";
import { PageContentSchema } from "./page";
import { SurveyContentSchema } from "./survey";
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
 * optional fields: a page, a quiz or an assignment. A page's blocks are a
 * union of their own, so a video block cannot be built without a playback
 * URL and a text block cannot carry a duration it does not have.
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

/** Why an address cannot be a video lesson, for the person who pasted it. */
export const UNPLAYABLE_VIDEO_MESSAGE =
  "That address is not a video a lesson can play. Use a YouTube or Vimeo link, or a link that ends in .mp4, .webm or .m3u8 — or upload the file.";

export const QuizContentSchema = z.object({
  type: z.literal("QUIZ"),
  quizId: IdSchema,
});

export const AssignmentContentSchema = z.object({
  type: z.literal("ASSIGNMENT"),
  assignmentId: IdSchema,
});

export type QuizContent = z.infer<typeof QuizContentSchema>;
export type AssignmentContent = z.infer<typeof AssignmentContentSchema>;

/**
 * A lesson is a page of blocks, a quiz, an assignment (decision 213) or a
 * survey (decision 217). The page's own union, of blocks, is in page.ts.
 */
export const UnitContentSchema = z.discriminatedUnion("type", [
  PageContentSchema,
  QuizContentSchema,
  AssignmentContentSchema,
  SurveyContentSchema,
]);
export type UnitContent = z.infer<typeof UnitContentSchema>;

/** The one block a withheld page carries, in place of the lesson's own. */
export const WITHHELD_PAGE_TEXT =
  "<p>This lesson opens when you reach it in the course.</p>";

/**
 * A lesson's content as the course detail sends it to somebody who may not
 * read it yet: a lesson that has not opened for them (267), or any lesson of
 * an assigned-only course they are not on. DECISIONS 315.
 *
 * The same shape as the real thing, so `CourseDetail` keeps one contract,
 * but nothing of the lesson in it. A page is one note saying it opens later;
 * a survey keeps its setting and loses its questions; a quiz or an assignment
 * keeps only its id, which says nothing, because the routes behind it check
 * the enrolment and the lock themselves (319). The API and the mock both use
 * this.
 */
export function withheldContent(content: UnitContent): UnitContent {
  switch (content.type) {
    case "PAGE":
      return {
        type: "PAGE",
        blocks: [
          {
            id: IdSchema.parse("withheld"),
            kind: "TEXT",
            style: "NOTE",
            html: WITHHELD_PAGE_TEXT,
          },
        ],
      };
    case "SURVEY":
      return { type: "SURVEY", anonymous: content.anonymous, questions: [] };
    case "QUIZ":
      return { type: "QUIZ", quizId: content.quizId };
    case "ASSIGNMENT":
      return { type: "ASSIGNMENT", assignmentId: content.assignmentId };
  }
}

/**
 * What counts as finishing a unit. Also a union, because "reached the end"
 * and "passed the quiz" are not the same kind of rule and the player has to
 * branch on them anyway.
 *
 * A page is REACHED_END or MANUAL. "Watch 90%" was a rule of the whole unit
 * while a unit could only be one video; it is a video or audio block's
 * `requiredPercent` now, so a page with two videos can require both.
 */
export const CompletionCriteriaSchema = z.discriminatedUnion("kind", [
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
  /**
   * Whether finishing this lesson is part of finishing the course, when the
   * course's rule is `CHOSEN_UNITS`. True for every lesson until an author
   * says otherwise, and read by no other rule. DECISIONS 302.
   */
  countsTowardCompletion: z.boolean(),
  /**
   * Derived, never stored: true for somebody on a course whose lessons open
   * in order, until the lessons before this one are finished. Always false
   * for an author previewing. DECISIONS 267.
   */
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

/**
 * Where in an employee's development journey a course belongs, in journey
 * order. Suggestions only, like categories: a stage is free text, and an
 * organisation's own sort after these. DECISIONS 272.
 */
export const SUGGESTED_COURSE_STAGES = [
  "Entry",
  "First 30 Days",
  "First 60 Days",
  "First 90 Days",
  "4–6 Months",
] as const;

/**
 * How far along a course is meant for, as learners see it: a tag on its card
 * and its page, and a filter in the catalogue. Suggestions only, in the order
 * they sort; an organisation's own come after them. Not the points ladder's
 * Level, which is something a learner earns. DECISIONS 272, 277.
 */
export const SUGGESTED_COURSE_LEVELS = [
  "Beginner",
  "Intermediate",
  "Advanced",
  "Level 1",
  "Level 2",
  "Level 3",
] as const;

const LEVEL_STEPS = new Map<string, 1 | 2 | 3>([
  ["beginner", 1],
  ["intermediate", 2],
  ["advanced", 3],
  ["level 1", 1],
  ["level 2", 2],
  ["level 3", 3],
]);

/**
 * How many of a level tag's three bars a level fills: one for Beginner or
 * Level 1, three for Advanced or Level 3. Null for a level an organisation
 * typed itself, which shows its name alone, because there is no telling
 * where "Senior" sits. Matched without case. DECISIONS 277.
 */
export function courseLevelSteps(level: string): 1 | 2 | 3 | null {
  return LEVEL_STEPS.get(level.trim().toLowerCase()) ?? null;
}

/** What a stage or a level can be, once it is set. */
export const CourseLabelSchema = z
  .string()
  .trim()
  .min(1)
  .max(60, "Keep it under 60 characters.");

/** Every stage and level any course here uses, for the admin's filters and suggestions. */
export const CourseStagesAndLevelsSchema = z.object({
  stages: z.array(z.string().min(1)),
  levels: z.array(z.string().min(1)),
});
export type CourseStagesAndLevels = z.infer<typeof CourseStagesAndLevelsSchema>;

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
  /** Where in the employee's journey it belongs: "Entry". Null when not set. */
  stage: z.string().min(1).nullable(),
  /** How far along it is meant for: "Beginner". Learners see it. Null when not set. */
  level: z.string().min(1).nullable(),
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
  /** Each lesson opens once the ones before it are finished. DECISIONS 267. */
  lessonsInOrder: z.boolean(),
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
  stage: true,
  level: true,
  status: true,
  visibility: true,
  estimatedMinutes: true,
  unitCount: true,
  certificateTemplateId: true,
  updatedAt: true,
});
export type CourseSummary = z.infer<typeof CourseSummarySchema>;
