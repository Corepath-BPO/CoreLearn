import { z } from "zod";

import { IdSchema, IsoDateTimeSchema } from "./primitives";
import {
  CourseStatusSchema,
  EnrollmentStatusSchema,
  RoleSchema,
  SubmissionStatusSchema,
  UserStatusSchema,
} from "./enums";

/**
 * Request shapes.
 *
 * Every list endpoint takes a cursor and returns `{ items, nextCursor, total }`,
 * so pagination works the same way everywhere and the hooks can share one
 * infinite-query wrapper later.
 */

export const CursorParamsSchema = z.object({
  cursor: z.string().nullable().optional(),
  limit: z.number().int().positive().max(100).optional(),
});
export type CursorParams = z.infer<typeof CursorParamsSchema>;

export const CourseListParamsSchema = CursorParamsSchema.extend({
  search: z.string().optional(),
  status: CourseStatusSchema.optional(),
  category: z.string().optional(),
  instructorId: IdSchema.optional(),
  sort: z.enum(["updated", "title", "enrolled"]).optional(),
});
export type CourseListParams = z.infer<typeof CourseListParamsSchema>;

export const CatalogParamsSchema = CursorParamsSchema.extend({
  search: z.string().optional(),
  category: z.string().optional(),
  /** Duration buckets the catalog filters offer. */
  duration: z.enum(["under-15", "15-45", "45-plus"]).optional(),
  hasCertificate: z.boolean().optional(),
});
export type CatalogParams = z.infer<typeof CatalogParamsSchema>;

export const MyLearningParamsSchema = CursorParamsSchema.extend({
  status: EnrollmentStatusSchema.optional(),
  category: z.string().optional(),
  /** "Due this week" and friends, rather than a raw date range. */
  due: z.enum(["overdue", "this-week", "this-month", "none"]).optional(),
  sort: z.enum(["due", "recent", "title", "shortest"]).optional(),
});
export type MyLearningParams = z.infer<typeof MyLearningParamsSchema>;

export const UserListParamsSchema = CursorParamsSchema.extend({
  search: z.string().optional(),
  role: RoleSchema.optional(),
  status: UserStatusSchema.optional(),
  groupId: IdSchema.optional(),
});
export type UserListParams = z.infer<typeof UserListParamsSchema>;

export const EnrollmentListParamsSchema = CursorParamsSchema.extend({
  courseId: IdSchema.optional(),
  userId: IdSchema.optional(),
  groupId: IdSchema.optional(),
  status: EnrollmentStatusSchema.optional(),
});
export type EnrollmentListParams = z.infer<typeof EnrollmentListParamsSchema>;

export const GradingQueueParamsSchema = CursorParamsSchema.extend({
  status: SubmissionStatusSchema.optional(),
  courseId: IdSchema.optional(),
});
export type GradingQueueParams = z.infer<typeof GradingQueueParamsSchema>;

/* ---- Mutations ---------------------------------------------------------- */

export const CreateCourseRequestSchema = z.object({
  title: z.string().min(1, "Give the course a title"),
  category: z.string().min(1, "Pick a category"),
  /** Blank, or seeded from a template. */
  templateId: IdSchema.nullable(),
});
export type CreateCourseRequest = z.infer<typeof CreateCourseRequestSchema>;

export const UpdateCourseRequestSchema = z.object({
  title: z.string().min(1).optional(),
  summary: z.string().optional(),
  description: z.string().optional(),
  category: z.string().min(1).optional(),
  visibility: z.enum(["CATALOG", "ASSIGNED_ONLY"]).optional(),
  completionRule: z.enum(["ALL_UNITS", "ALL_UNITS_AND_PASS_QUIZZES"]).optional(),
  certificateTemplateId: IdSchema.nullable().optional(),
  dueInDays: z.number().int().positive().nullable().optional(),
  prerequisiteCourseIds: z.array(IdSchema).optional(),
  instructorIds: z.array(IdSchema).optional(),
});
export type UpdateCourseRequest = z.infer<typeof UpdateCourseRequestSchema>;

/** One item of the pre-publish checklist. */
export const PublishIssueSchema = z.object({
  code: z.enum([
    "NO_COVER_IMAGE",
    "EMPTY_SECTION",
    "EMPTY_UNIT",
    "QUIZ_WITHOUT_CORRECT_ANSWER",
    "NO_SUMMARY",
  ]),
  message: z.string().min(1),
  /** Where to go and fix it. */
  unitId: IdSchema.nullable(),
  blocking: z.boolean(),
});
export type PublishIssue = z.infer<typeof PublishIssueSchema>;

export const PublishCheckSchema = z.object({
  issues: z.array(PublishIssueSchema),
  canPublish: z.boolean(),
});
export type PublishCheck = z.infer<typeof PublishCheckSchema>;

export const InviteUsersRequestSchema = z.object({
  emails: z.array(z.string()).min(1, "Add at least one email address"),
  role: RoleSchema,
  groupIds: z.array(IdSchema),
});
export type InviteUsersRequest = z.infer<typeof InviteUsersRequestSchema>;

export const EnrolRequestSchema = z.object({
  courseIds: z.array(IdSchema),
  pathIds: z.array(IdSchema),
  userIds: z.array(IdSchema),
  groupIds: z.array(IdSchema),
  dueAt: IsoDateTimeSchema.nullable(),
});
export type EnrolRequest = z.infer<typeof EnrolRequestSchema>;

/** What the enrolment wizard shows on its review step before confirming. */
export const EnrolPreviewSchema = z.object({
  courseCount: z.number().int().nonnegative(),
  pathCount: z.number().int().nonnegative(),
  /** People, after de-duplicating group overlap. */
  learnerCount: z.number().int().nonnegative(),
  /** Enrolments that already exist and will be skipped. */
  alreadyEnrolledCount: z.number().int().nonnegative(),
  newEnrollmentCount: z.number().int().nonnegative(),
});
export type EnrolPreview = z.infer<typeof EnrolPreviewSchema>;

export const GradeSubmissionRequestSchema = z.object({
  submissionId: IdSchema,
  grade: z.number().int().min(0).max(100),
  feedback: z.string().min(1, "Leave some feedback"),
  requestRevision: z.boolean(),
});
export type GradeSubmissionRequest = z.infer<typeof GradeSubmissionRequestSchema>;

export const SubmitAssignmentRequestSchema = z.object({
  assignmentId: IdSchema,
  text: z.string().nullable(),
  fileNames: z.array(z.string()),
});
export type SubmitAssignmentRequest = z.infer<typeof SubmitAssignmentRequestSchema>;

export const RecordProgressRequestSchema = z.object({
  enrollmentId: IdSchema,
  unitId: IdSchema,
  positionSeconds: z.number().nonnegative().optional(),
  completed: z.boolean().optional(),
});
export type RecordProgressRequest = z.infer<typeof RecordProgressRequestSchema>;

export const CreateNoteRequestSchema = z.object({
  unitId: IdSchema,
  body: z.string().min(1, "Write something first"),
  positionSeconds: z.number().nonnegative().nullable(),
});
export type CreateNoteRequest = z.infer<typeof CreateNoteRequestSchema>;
