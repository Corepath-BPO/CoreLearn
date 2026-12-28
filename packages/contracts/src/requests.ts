import { z } from "zod";

import {
  AssetPathSchema,
  EmailSchema,
  IdSchema,
  IsoDateTimeSchema,
  LogoSourceSchema,
} from "./primitives";
import {
  CompletionRuleSchema,
  CourseStatusSchema,
  EnrollmentStatusSchema,
  FeedbackModeSchema,
  RoleSchema,
  SubmissionStatusSchema,
  BadgeIconKeySchema,
  UnitTypeSchema,
  UserStatusSchema,
} from "./enums";
import {
  CompletionCriteriaSchema,
  CourseDetailSchema,
  CourseLabelSchema,
  UnitContentSchema,
} from "./course";
import { CertificateDesignSchema, CertificateSchema } from "./enrollment";
import { TenantSettingsSchema, TimeZoneSchema, UserSummarySchema } from "./org";
import { ASSIGNMENT_FILE_EXTENSIONS, QuestionSchema } from "./assessment";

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
  stage: z.string().optional(),
  level: z.string().optional(),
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
  /** A course's level, exactly as it is written. DECISIONS 277. */
  level: z.string().optional(),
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
  /** Optional, and null or left out for none. DECISIONS 272. */
  stage: CourseLabelSchema.nullable().optional(),
  level: CourseLabelSchema.nullable().optional(),
  /** Blank, or seeded from a template. */
  templateId: IdSchema.nullable(),
});
export type CreateCourseRequest = z.infer<typeof CreateCourseRequestSchema>;

/**
 * Section and unit authoring.
 *
 * Reordering takes the whole list of ids rather than a from/to pair. A drag
 * that crosses sections is the same call as a drag inside one — the units
 * named are the units that section now holds, in that order — which means the
 * builder has one mutation to reason about instead of two plus a move.
 */
export const CreateSectionRequestSchema = z.object({
  courseId: IdSchema,
  title: z.string().min(1, "Give the module a title"),
});
export type CreateSectionRequest = z.infer<typeof CreateSectionRequestSchema>;

export const ReorderSectionsRequestSchema = z.object({
  courseId: IdSchema,
  sectionIds: z.array(IdSchema),
});
export type ReorderSectionsRequest = z.infer<typeof ReorderSectionsRequestSchema>;

export const CreateUnitRequestSchema = z.object({
  sectionId: IdSchema,
  title: z.string().min(1, "Give the lesson a title"),
  type: UnitTypeSchema,
});
export type CreateUnitRequest = z.infer<typeof CreateUnitRequestSchema>;

export const UpdateUnitRequestSchema = z.object({
  title: z.string().min(1, "A lesson needs a title").optional(),
  estimatedMinutes: z.number().int().positive().optional(),
  /** Must stay the same variant as the unit's type. */
  content: UnitContentSchema.optional(),
  completionCriteria: CompletionCriteriaSchema.optional(),
  /** Whether it is one of the chosen lessons. DECISIONS 302. */
  countsTowardCompletion: z.boolean().optional(),
});
export type UpdateUnitRequest = z.infer<typeof UpdateUnitRequestSchema>;

/**
 * An assignment lesson's brief and what may be handed in. DECISIONS 235.
 *
 * Its own request rather than part of UpdateUnitRequest: an assignment lesson's
 * content is only a pointer to the assignment row, and these are that row's
 * fields. Its title follows the lesson's, so it is not here.
 */
export const UpdateAssignmentBriefRequestSchema = z
  .object({
    instructions: z
      .string()
      .trim()
      .min(1, "Write the brief — what to hand in, and what good looks like.")
      .max(10_000, "Keep the brief under 10,000 characters."),
    allowText: z.boolean(),
    allowFiles: z.boolean(),
    /** Extensions with their dot, lower case: ".pdf". */
    acceptedFileTypes: z.array(
      z.string().refine((extension) => ASSIGNMENT_FILE_EXTENSIONS.includes(extension), {
        message: "That is not a kind of file an assignment can take.",
      }),
    ),
    maxFileSizeBytes: z
      .number()
      .int()
      .positive()
      .max(50 * 1024 * 1024, "Files can be up to 50MB."),
  })
  .refine((brief) => brief.allowText || brief.allowFiles, {
    message: "Let people write an answer, attach a file, or both.",
    path: ["allowText"],
  })
  .refine((brief) => !brief.allowFiles || brief.acceptedFileTypes.length > 0, {
    message: "Pick at least one kind of file they can attach.",
    path: ["acceptedFileTypes"],
  });
export type UpdateAssignmentBriefRequest = z.infer<
  typeof UpdateAssignmentBriefRequestSchema
>;

export const ReorderUnitsRequestSchema = z.object({
  /** The section the listed units belong to afterwards. */
  sectionId: IdSchema,
  unitIds: z.array(IdSchema),
});
export type ReorderUnitsRequest = z.infer<typeof ReorderUnitsRequestSchema>;

/**
 * What a lesson planned in the outline becomes. A lesson is a page, made
 * with one text block until its first part is picked; the other three open
 * in editors of their own. DECISIONS 276.
 */
export const PLANNED_UNIT_TYPES = ["TEXT", "QUIZ", "ASSIGNMENT", "SURVEY"] as const;
export type PlannedUnitType = (typeof PLANNED_UNIT_TYPES)[number];

export const PlannedLessonSchema = z.object({
  /** A lesson the course already has, or null for one to make. */
  id: IdSchema.nullable(),
  title: z.string().trim().min(1, "Give every lesson a title").max(200),
  /** Only read for a new lesson: an existing one stays what it is. */
  type: z.enum(PLANNED_UNIT_TYPES),
});
export type PlannedLesson = z.infer<typeof PlannedLessonSchema>;

export const PlannedModuleSchema = z.object({
  /** A module (section) the course already has, or null for one to make. */
  id: IdSchema.nullable(),
  title: z.string().trim().min(1, "Give every module a title").max(200),
  lessons: z.array(PlannedLessonSchema).max(100),
});
export type PlannedModule = z.infer<typeof PlannedModuleSchema>;

/**
 * The whole outline, typed in one list: modules in order, each with its
 * lessons in order. DECISIONS 276.
 *
 * It says what the course holds afterwards, as the reorder requests do, so one
 * call makes, renames, moves and removes. A module or lesson the course has
 * and the list leaves out is deleted, with everyone's progress on it, so the
 * planner asks before sending a list that leaves any out.
 */
export const PlanOutlineRequestSchema = z.object({
  courseId: IdSchema,
  modules: z.array(PlannedModuleSchema).max(50),
});
export type PlanOutlineRequest = z.infer<typeof PlanOutlineRequestSchema>;

/**
 * Replaces a quiz's questions wholesale.
 *
 * A per-question endpoint would need its own ordering and id allocation, and
 * the builder edits the whole set on one screen anyway. Sending the list is
 * both simpler and atomic — a half-saved quiz is not a state worth supporting.
 */
export const SaveQuizRequestSchema = z.object({
  quizId: IdSchema,
  title: z.string().min(1, "Give the quiz a title"),
  passMark: z.number().int().min(1).max(100),
  timeLimitSeconds: z.number().int().positive().nullable(),
  attemptsAllowed: z.number().int().positive().nullable(),
  shuffleQuestions: z.boolean(),
  feedbackMode: FeedbackModeSchema,
  questions: z.array(QuestionSchema),
});
export type SaveQuizRequest = z.infer<typeof SaveQuizRequestSchema>;

export const UpdateCourseRequestSchema = z.object({
  title: z.string().min(1).optional(),
  summary: z.string().optional(),
  description: z.string().optional(),
  category: z.string().min(1).optional(),
  /** Null clears it. DECISIONS 272. */
  stage: CourseLabelSchema.nullable().optional(),
  level: CourseLabelSchema.nullable().optional(),
  /** An uploaded cover's address, or any image address; null takes it down. */
  coverImageUrl: AssetPathSchema.nullable().optional(),
  visibility: z.enum(["CATALOG", "ASSIGNED_ONLY"]).optional(),
  completionRule: CompletionRuleSchema.optional(),
  certificateTemplateId: IdSchema.nullable().optional(),
  dueInDays: z.number().int().positive().nullable().optional(),
  lessonsInOrder: z.boolean().optional(),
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
  /** The section, for one with no lessons, so the checklist can go to it. */
  sectionId: IdSchema.nullable().optional(),
  /**
   * The block still to fill in, for a lesson that has one, so the checklist
   * opens the lesson at it rather than at the top. DECISIONS 289.
   */
  blockId: IdSchema.nullable().optional(),
  blocking: z.boolean(),
});
export type PublishIssue = z.infer<typeof PublishIssueSchema>;

export const PublishCheckSchema = z.object({
  issues: z.array(PublishIssueSchema),
  canPublish: z.boolean(),
});
export type PublishCheck = z.infer<typeof PublishCheckSchema>;

/**
 * What deleting a course would take with it, asked before the question is.
 *
 * A course anybody has been enrolled on cannot be deleted: their progress and
 * certificates refer to it, and deleting it would delete those too. It can be
 * archived instead. The other three are what deleting quietly undoes, so the
 * question can say so.
 */
export const CourseDeleteCheckSchema = z.object({
  enrolments: z.number().int().nonnegative(),
  certificates: z.number().int().nonnegative(),
  /** Learning paths it would be taken out of. */
  paths: z.number().int().nonnegative(),
  /** Groups that enrol their new members on it. */
  groups: z.number().int().nonnegative(),
  /** Other courses that ask for it to be finished first. */
  dependents: z.number().int().nonnegative(),
  canDelete: z.boolean(),
});
export type CourseDeleteCheck = z.infer<typeof CourseDeleteCheckSchema>;

export const InviteUsersRequestSchema = z.object({
  emails: z.array(z.string()).min(1, "Add at least one email address"),
  /*
   * Not SUPER_ADMIN. That role was meant for CoreLearn's own staff, who now
   * have accounts of their own outside any organisation (DECISIONS 228); an
   * organisation's administrator has never been allowed to hand it out, and
   * the API, not just the menu, has to say so.
   */
  role: RoleSchema.exclude(["SUPER_ADMIN"]),
  groupIds: z.array(IdSchema),
});
export type InviteUsersRequest = z.infer<typeof InviteUsersRequestSchema>;

/** The same three an invitation can offer, for the same reason. DECISIONS 313. */
export const ChangeRoleRequestSchema = InviteUsersRequestSchema.pick({ role: true });
export type ChangeRoleRequest = z.infer<typeof ChangeRoleRequestSchema>;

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

/**
 * Publishing, and optionally giving the course to people in the same step.
 * DECISIONS 302.
 *
 * `assign` is the enrolment wizard's people and groups, for this one course,
 * enrolled in the same transaction as the publish: either both happen or
 * neither does. On a course already published it only enrols.
 */
export const PublishAssignSchema = z.object({
  userIds: z.array(IdSchema),
  groupIds: z.array(IdSchema),
  /** Null for the course's own "due N days after", if it has one. */
  dueAt: IsoDateTimeSchema.nullable(),
});
export type PublishAssign = z.infer<typeof PublishAssignSchema>;

export const PublishCourseRequestSchema = z.object({
  assign: PublishAssignSchema.nullable().optional(),
});
export type PublishCourseRequest = z.infer<typeof PublishCourseRequestSchema>;

export const PublishResultSchema = z.object({
  course: CourseDetailSchema,
  /** New enrolments; anybody already on the course is skipped. */
  enrolledCount: z.number().int().nonnegative(),
  /**
   * How many of them are sent the "you have been assigned" email: active
   * people who have not switched it off. Somebody still invited is told by
   * their invitation instead.
   */
  emailCount: z.number().int().nonnegative(),
});
export type PublishResult = z.infer<typeof PublishResultSchema>;

/* ---- People and delivery administration --------------------------------- */

export const SaveGroupRequestSchema = z.object({
  /** Null creates; an id renames the group it names. */
  groupId: IdSchema.nullable(),
  name: z.string().min(1, "Give the group a name"),
  description: z.string(),
  autoEnrollCourseIds: z.array(IdSchema),
  autoEnrollPathIds: z.array(IdSchema),
});
export type SaveGroupRequest = z.infer<typeof SaveGroupRequestSchema>;

/**
 * Membership is set, not added to.
 *
 * The same reasoning as reordering a section's units: sending the list the
 * group holds afterwards makes "add three and remove one" a single edit
 * instead of four calls that can half-fail.
 */
export const SetGroupMembersRequestSchema = z.object({
  groupId: IdSchema,
  userIds: z.array(IdSchema),
});
export type SetGroupMembersRequest = z.infer<typeof SetGroupMembersRequestSchema>;

export const SavePathRequestSchema = z.object({
  pathId: IdSchema.nullable(),
  title: z.string().min(1, "Give the path a title"),
  description: z.string(),
  /** Ordered. Position in this array is the step number. */
  courseIds: z.array(IdSchema),
  enforceOrder: z.boolean(),
  certificateTemplateId: IdSchema.nullable(),
});
export type SavePathRequest = z.infer<typeof SavePathRequestSchema>;

export const CertificateListParamsSchema = CursorParamsSchema.extend({
  search: z.string().optional(),
  courseId: IdSchema.optional(),
  /** "expiring" is within the tenant's reminder window; "expired" has lapsed. */
  state: z.enum(["valid", "expiring", "expired"]).optional(),
});
export type CertificateListParams = z.infer<typeof CertificateListParamsSchema>;

/** A certificate with the person attached, for the admin list. */
export const CertificateRowSchema = z.object({
  certificate: CertificateSchema,
  user: UserSummarySchema,
  courseTitle: z.string().min(1),
});
export type CertificateRow = z.infer<typeof CertificateRowSchema>;

export const SaveBadgeRequestSchema = z.object({
  badgeId: IdSchema.nullable(),
  name: z.string().min(1, "Give the badge a name"),
  description: z.string().min(1, "Say what it is for"),
  iconKey: BadgeIconKeySchema,
  criteria: z.string().min(1, "Say what earns it"),
});
export type SaveBadgeRequest = z.infer<typeof SaveBadgeRequestSchema>;

export const UpdateTenantRequestSchema = z.object({
  name: z.string().min(1, "The organisation needs a name").optional(),
  brandColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "A six-digit hex colour, like #4a7a25")
    .optional(),
  /** Null goes back to the organisation's own name. */
  productName: z.string().min(1).nullable().optional(),
  /**
   * Null clears it, which is why this is nullable rather than only optional:
   * leaving a field out means "unchanged", and an organisation has to be able
   * to take its logo down as well as put one up.
   */
  logoUrl: LogoSourceSchema.nullable().optional(),
  /** Null goes back to shrinking the full logo. */
  markUrl: LogoSourceSchema.nullable().optional(),
  /** Null goes back to "ask your organisation's administrator". */
  supportEmail: EmailSchema.nullable().optional(),
  timeZone: TimeZoneSchema.optional(),
  settings: TenantSettingsSchema.optional(),
});
export type UpdateTenantRequest = z.infer<typeof UpdateTenantRequestSchema>;

export const GradeSubmissionRequestSchema = z.object({
  submissionId: IdSchema,
  grade: z.number().int().min(0).max(100),
  feedback: z.string().min(1, "Leave some feedback"),
  requestRevision: z.boolean(),
});
export type GradeSubmissionRequest = z.infer<typeof GradeSubmissionRequestSchema>;

/**
 * Marking one written quiz answer.
 *
 * Points rather than a percentage: the marker is judging this answer against
 * what it was worth, and the attempt's percentage is worked out from every
 * question once none are left waiting.
 */
export const MarkQuizAnswerRequestSchema = z.object({
  attemptId: IdSchema,
  questionId: IdSchema,
  pointsAwarded: z.number().int().nonnegative(),
  comment: z.string().min(1, "Say what earned the mark"),
});
export type MarkQuizAnswerRequest = z.infer<typeof MarkQuizAnswerRequestSchema>;

export const SubmitAssignmentRequestSchema = z.object({
  assignmentId: IdSchema,
  text: z.string().nullable(),
  /** Files uploaded first, with purpose SUBMISSION, by the person handing in. */
  fileIds: z.array(IdSchema),
});
export type SubmitAssignmentRequest = z.infer<typeof SubmitAssignmentRequestSchema>;

export const RecordProgressRequestSchema = z.object({
  enrollmentId: IdSchema,
  unitId: IdSchema,
  positionSeconds: z.number().nonnegative().optional(),
  /**
   * The video or audio block the position is in. A page can hold several, so
   * each keeps its own place; without one the position is the unit's.
   */
  blockId: IdSchema.optional(),
  /**
   * How far into that block has been watched without skipping: the furthest
   * point the player reached by playing, not where its playhead is. The server
   * credits it no faster than real time allows. DECISIONS 268.
   */
  watchedSeconds: z.number().nonnegative().optional(),
  completed: z.boolean().optional(),
});
export type RecordProgressRequest = z.infer<typeof RecordProgressRequestSchema>;

export const CreateNoteRequestSchema = z.object({
  unitId: IdSchema,
  body: z.string().min(1, "Write something first"),
  positionSeconds: z.number().nonnegative().nullable(),
});
export type CreateNoteRequest = z.infer<typeof CreateNoteRequestSchema>;

/**
 * Creating or changing a certificate template: what it is called, how long it
 * lasts, and how its certificates look. Leaving the design out keeps the one
 * it has — or, for a new template, starts it with the standard one.
 */
export const SaveCertificateTemplateRequestSchema = z.object({
  design: CertificateDesignSchema.optional(),
  name: z
    .string()
    .trim()
    .min(1, "Give the template a name")
    .max(80, "Keep it under 80 characters"),
  /** Null: it never expires. */
  expiresAfterDays: z
    .number()
    .int("Whole days")
    .positive("At least one day")
    .max(3650, "Ten years at most")
    .nullable(),
});
export type SaveCertificateTemplateRequest = z.infer<
  typeof SaveCertificateTemplateRequestSchema
>;
