import { z } from "zod";

import {
  AssetPathSchema,
  IdSchema,
  IsoDateTimeSchema,
  SlugSchema,
  UrlSchema,
} from "./primitives";
import {
  EnrollmentSourceSchema,
  EnrollmentStatusSchema,
  UnitProgressStatusSchema,
} from "./enums";
import { CourseSummarySchema } from "./course";

/** Enrolment, per-unit progress, learning paths and certificates. */

export const UnitProgressSchema = z.object({
  enrollmentId: IdSchema,
  unitId: IdSchema,
  status: UnitProgressStatusSchema,
  /** Resume point for video and audio, to the second. */
  positionSeconds: z.number().nonnegative(),
  /** Where each video or audio block on a page got to, by block id: where it resumes from. */
  blockPositions: z.record(z.string(), z.number().nonnegative()),
  /**
   * How much of each video or audio block the server has credited as watched,
   * by block id: what "watched 90%" is checked against, and how far ahead a
   * must-watch block may be skipped to. DECISIONS 268.
   */
  blockWatched: z.record(z.string(), z.number().nonnegative()),
  completedAt: IsoDateTimeSchema.nullable(),
});
export type UnitProgress = z.infer<typeof UnitProgressSchema>;

export const EnrollmentSchema = z.object({
  id: IdSchema,
  tenantId: IdSchema,
  userId: IdSchema,
  courseId: IdSchema,
  source: EnrollmentSourceSchema,
  status: EnrollmentStatusSchema,
  progressPercent: z.number().int().min(0).max(100),
  /** Sum of the estimates on units not yet complete. Drives "12 min left". */
  minutesRemaining: z.number().int().nonnegative(),
  unitsRemaining: z.number().int().nonnegative(),
  dueAt: IsoDateTimeSchema.nullable(),
  enrolledAt: IsoDateTimeSchema,
  completedAt: IsoDateTimeSchema.nullable(),
  /** Where "Continue" goes. Null before the first unit is opened. */
  lastUnitId: IdSchema.nullable(),
  lastPositionSeconds: z.number().nonnegative(),
});
export type Enrollment = z.infer<typeof EnrollmentSchema>;

/**
 * An enrolment joined to its course — what nearly every learner screen wants,
 * and what stops Home from firing one request per card.
 */
export const EnrolledCourseSchema = z.object({
  enrollment: EnrollmentSchema,
  course: CourseSummarySchema,
  /** Title of the unit "Continue" resumes, when there is one. */
  nextUnitTitle: z.string().nullable(),
  nextUnitId: IdSchema.nullable(),
});
export type EnrolledCourse = z.infer<typeof EnrolledCourseSchema>;

export const LearningPathSchema = z.object({
  id: IdSchema,
  tenantId: IdSchema,
  title: z.string().min(1),
  slug: SlugSchema,
  description: z.string(),
  /** A web address, or an uploaded image: `/api/v1/files/<id>`. */
  coverImageUrl: AssetPathSchema.nullable(),
  /** Ordered. Position in this array is the step number. */
  courseIds: z.array(IdSchema),
  /** When true, a step unlocks only once the previous one is complete. */
  enforceOrder: z.boolean(),
  certificateTemplateId: IdSchema.nullable(),
  createdAt: IsoDateTimeSchema,
});
export type LearningPath = z.infer<typeof LearningPathSchema>;

/** One node of the path journey, as the visual path view renders it. */
export const PathStepSchema = z.object({
  course: CourseSummarySchema,
  status: z.enum(["COMPLETED", "CURRENT", "AVAILABLE", "LOCKED"]),
  progressPercent: z.number().int().min(0).max(100),
  minutesRemaining: z.number().int().nonnegative(),
});
export type PathStep = z.infer<typeof PathStepSchema>;

export const PathDetailSchema = LearningPathSchema.extend({
  steps: z.array(PathStepSchema),
  completedCount: z.number().int().nonnegative(),
  totalMinutesRemaining: z.number().int().nonnegative(),
});
export type PathDetail = z.infer<typeof PathDetailSchema>;

export const CertificateFieldSchema = z.object({
  id: IdSchema,
  /** Supports {learnerName}, {courseTitle}, {issuedDate}, {verificationCode}. */
  text: z.string().min(1),
  /** Percentage of the template's width and height. */
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  fontSize: z.number().int().positive(),
  align: z.enum(["left", "center", "right"]),
});
export type CertificateField = z.infer<typeof CertificateFieldSchema>;

/** Somebody who signs the certificate: a name over a line, and their role under it. */
export const CertificateSignatorySchema = z.object({
  name: z.string().trim().min(1, "Add their name").max(60, "Keep it under 60 characters"),
  role: z.string().trim().max(60, "Keep it under 60 characters"),
});
export type CertificateSignatory = z.infer<typeof CertificateSignatorySchema>;

/**
 * How a template's certificates look and what they say, set in the template
 * designer. A design rather than free-placed boxes, so that whatever an
 * administrator chooses still comes out balanced and legible; see
 * docs/DECISIONS.md 198. Every line of wording is the organisation's own.
 */
const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "A colour like #1F6F5C");

/** Faces for the heading and course title. Names describe the look, not the font file. */
export const CertificateTitleFontSchema = z.enum([
  "brand",
  "serif",
  "garamond",
  "engraved",
  "geometric",
  "typewriter",
]);
export type CertificateTitleFont = z.infer<typeof CertificateTitleFontSchema>;

/** The title faces, and two hands for the name. */
export const CertificateNameFontSchema = z.enum([
  ...CertificateTitleFontSchema.options,
  "script",
  "handwriting",
]);
export type CertificateNameFont = z.infer<typeof CertificateNameFontSchema>;

/**
 * A mark across the paper, behind the type: words, or the organisation's logo.
 * Faint by default; how faint, how big, at what angle and whether it repeats
 * are the administrator's. DECISIONS 205.
 */
export const CertificateWatermarkSchema = z.object({
  kind: z.enum(["none", "text", "logo"]),
  /** For a text mark. Empty uses the organisation's name. */
  text: z.string().trim().max(40, "Keep it under 40 characters"),
  /** Hundredths of the sheet's width, for the height of the letters or the logo. */
  size: z.number().int().min(4).max(40),
  /** Percent. A watermark that competes with the name is not a watermark. */
  opacity: z.number().int().min(2).max(40),
  /** Degrees, anticlockwise from level: 0 lies flat, 90 stands upright. */
  angle: z.number().int().min(-90).max(90),
  color: z.enum(["accent", "ink"]),
  /** One large mark in the middle, or the same mark tiled across the sheet. */
  layout: z.enum(["single", "tiled"]),
});
export type CertificateWatermark = z.infer<typeof CertificateWatermarkSchema>;

export const NO_WATERMARK: CertificateWatermark = {
  kind: "none",
  text: "",
  size: 14,
  opacity: 8,
  angle: 30,
  color: "accent",
  layout: "single",
};

/** Papers offered in the designer; any other colour can be picked too. */
export const CERTIFICATE_PAPERS: readonly { name: string; color: string }[] = [
  { name: "White", color: "#ffffff" },
  { name: "Ivory", color: "#fbf7ee" },
  { name: "Parchment", color: "#f1e6cc" },
  { name: "Mist", color: "#e8eef2" },
  { name: "Charcoal", color: "#22252a" },
  { name: "Navy", color: "#14213d" },
];

export const CertificateDesignSchema = z.object({
  /** Classic: a double rule and centred type. Modern: a band of colour across the top. Minimal: left-aligned, a rule down the side. */
  style: z.enum(["classic", "modern", "minimal"]),
  /** Null follows the organisation's brand colour, and changes when it does. */
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "A colour like #1F6F5C")
    .nullable(),
  heading: z
    .string()
    .trim()
    .min(1, "Give it a heading")
    .max(60, "Keep it under 60 characters"),
  /** The line above the learner's name. */
  intro: z.string().trim().max(80, "Keep it under 80 characters"),
  /** The line between the learner's name and what they finished. */
  completion: z.string().trim().max(80, "Keep it under 80 characters"),
  /** An optional sentence under the course title — what it qualifies them for. */
  closing: z.string().trim().max(200, "Keep it under 200 characters"),
  signatories: z.array(CertificateSignatorySchema).max(2, "Two signatures at most"),
  showLogo: z.boolean(),
  showIssuer: z.boolean(),
  showVerificationCode: z.boolean(),

  /*
   * Added after the first designer (DECISIONS 205). Each has a default, so a
   * design saved before them still parses and looks as it did.
   */
  /** The heading and the course title. */
  titleFont: CertificateTitleFontSchema.default("brand"),
  /** The learner's name — the one place a script face reads well. */
  nameFont: CertificateNameFontSchema.default("brand"),
  /** Null follows the app's light or dark theme; a colour is the paper itself. */
  backgroundColor: HexColorSchema.nullable().default(null),
  /** A faint texture in the accent colour, behind everything. */
  pattern: z.enum(["none", "dots", "lines", "grid"]).default("none"),
  orientation: z.enum(["landscape", "portrait"]).default("landscape"),
  /** A rosette in the accent colour, by the signatures. */
  showSeal: z.boolean().default(false),
  logoSize: z.enum(["small", "medium", "large"]).default("medium"),
  watermark: CertificateWatermarkSchema.default(NO_WATERMARK),
});
export type CertificateDesign = z.infer<typeof CertificateDesignSchema>;

/** What every template looks like until somebody changes it — the standard certificate. */
export const DEFAULT_CERTIFICATE_DESIGN: CertificateDesign =
  CertificateDesignSchema.parse({
    style: "modern",
    accentColor: null,
    heading: "Certificate of completion",
    intro: "This certifies that",
    completion: "has completed",
    closing: "",
    signatories: [],
    showLogo: true,
    showIssuer: true,
    showVerificationCode: true,
  });

export const CertificateTemplateSchema = z.object({
  id: IdSchema,
  tenantId: IdSchema,
  name: z.string().min(1),
  backgroundUrl: UrlSchema.nullable(),
  fields: z.array(CertificateFieldSchema),
  /** Absent in anything stored before the designer, which is the standard design. */
  design: CertificateDesignSchema.default(DEFAULT_CERTIFICATE_DESIGN),
  /** Null means it never expires. */
  expiresAfterDays: z.number().int().positive().nullable(),
});
export type CertificateTemplate = z.infer<typeof CertificateTemplateSchema>;

/**
 * The layout every template starts with: the learner's name large in the
 * middle, the course under it, then the date and the code that verifies it.
 * There is no layout editor yet, so it is also the layout every template has.
 */
export const DEFAULT_CERTIFICATE_FIELDS: CertificateField[] =
  CertificateFieldSchema.array().parse([
    { id: "f1", text: "{learnerName}", x: 50, y: 42, fontSize: 36, align: "center" },
    { id: "f2", text: "{courseTitle}", x: 50, y: 56, fontSize: 20, align: "center" },
    {
      id: "f3",
      text: "Issued {issuedDate}",
      x: 50,
      y: 74,
      fontSize: 12,
      align: "center",
    },
    { id: "f4", text: "{verificationCode}", x: 50, y: 82, fontSize: 10, align: "center" },
  ]);

/** What the pickers, the templates list and the designer need. */
export const CertificateTemplateSummarySchema = CertificateTemplateSchema.pick({
  id: true,
  name: true,
  expiresAfterDays: true,
  design: true,
});
export type CertificateTemplateSummary = z.infer<typeof CertificateTemplateSummarySchema>;

export const CertificateSchema = z.object({
  id: IdSchema,
  tenantId: IdSchema,
  userId: IdSchema,
  /** Exactly one of these is set — a certificate is for a course or a path. */
  courseId: IdSchema.nullable(),
  pathId: IdSchema.nullable(),
  templateId: IdSchema,
  title: z.string().min(1),
  learnerName: z.string().min(1),
  verificationCode: z.string().min(6),
  issuedAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema.nullable(),
  /**
   * Its template's design as it is now, so a template changed after issue
   * changes how the certificate looks — never what it says it certifies.
   * Absent reads as DEFAULT_CERTIFICATE_DESIGN.
   */
  design: CertificateDesignSchema.optional(),
});
export type Certificate = z.infer<typeof CertificateSchema>;

/**
 * Whether a newer certificate has taken this one's place: the same person's,
 * for the same course or path. It still counts until it runs out, but nobody
 * has anything left to do about it. DECISIONS 325.
 */
export function isRenewed(
  certificate: Certificate,
  issued: readonly Certificate[],
): boolean {
  return issued.some(
    (other) =>
      other.userId === certificate.userId &&
      other.courseId === certificate.courseId &&
      other.pathId === certificate.pathId &&
      Date.parse(other.issuedAt) > Date.parse(certificate.issuedAt),
  );
}

/** The public /verify/[code] response. Deliberately minimal. */
export const CertificateVerificationSchema = z.discriminatedUnion("result", [
  z.object({
    result: z.literal("VALID"),
    learnerName: z.string().min(1),
    title: z.string().min(1),
    organizationName: z.string().min(1),
    issuedAt: IsoDateTimeSchema,
    expiresAt: IsoDateTimeSchema.nullable(),
  }),
  z.object({
    result: z.literal("EXPIRED"),
    learnerName: z.string().min(1),
    title: z.string().min(1),
    organizationName: z.string().min(1),
    issuedAt: IsoDateTimeSchema,
    expiresAt: IsoDateTimeSchema,
  }),
  z.object({ result: z.literal("NOT_FOUND") }),
]);
export type CertificateVerification = z.infer<typeof CertificateVerificationSchema>;
