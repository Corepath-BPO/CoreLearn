import { z } from "zod";

import { IdSchema, IsoDateTimeSchema } from "./primitives";
import { CourseSummarySchema, UnitContentSchema, UnitSchema } from "./course";
import { EnrolledCourseSchema, EnrollmentSchema, UnitProgressSchema } from "./enrollment";
import { StreakSchema } from "./engagement";
import { TodoItemSchema } from "./todo";
import { UserSummarySchema } from "./org";
import { UserStatusSchema } from "./enums";

/**
 * Composite view models.
 *
 * These exist because the screens that need them would otherwise fire one
 * request per card. Learner home is the clearest case: it answers "what should
 * I do next", and that answer has to arrive in one response or the page
 * assembles itself in front of the learner.
 */

export const WeeklyGoalSchema = z.object({
  minutesDone: z.number().int().nonnegative(),
  minutesGoal: z.number().int().positive(),
});
export type WeeklyGoal = z.infer<typeof WeeklyGoalSchema>;

export const LearnerHomeSchema = z.object({
  /** Everything there is to do, most urgent first. Not cut short. `toDoList`. */
  todo: z.array(TodoItemSchema),
  /**
   * The Continue card. Null for a brand-new learner, who gets the welcome state.
   * `todo` replaces it, and it goes once the webapp no longer reads it.
   */
  continueLearning: EnrolledCourseSchema.nullable(),
  weeklyGoal: WeeklyGoalSchema,
  streak: StreakSchema,
  /** Overdue first, then soonest. */
  dueSoon: z.array(EnrolledCourseSchema),
  inProgress: z.array(EnrolledCourseSchema),
  recommended: z.array(CourseSummarySchema),
  /** Drives the welcome state instead of the normal layout. */
  isNewLearner: z.boolean(),
});
export type LearnerHome = z.infer<typeof LearnerHomeSchema>;

/**
 * Everything the lesson player needs for one unit: the unit itself, where the
 * learner is in the course, and what Previous/Next point at.
 */
export const PlayerUnitSchema = z.object({
  /**
   * The lesson. Its content is null while it is locked (`isLocked`): a
   * lesson that has not opened yet is not sent, only its title and place.
   */
  unit: UnitSchema.extend({ content: UnitContentSchema.nullable() }),
  /**
   * While the lesson is locked, the one to finish first: the first lesson of
   * the course not yet finished. Null when it is open. DECISIONS 267.
   */
  unlockAfter: z.object({ unitId: IdSchema, title: z.string().min(1) }).nullable(),
  /** Whether the lesson after this one is still locked, for the Next button. */
  nextUnitLocked: z.boolean(),
  courseId: IdSchema,
  courseTitle: z.string().min(1),
  courseSlug: z.string().min(1),
  sectionTitle: z.string().min(1),
  /**
   * Both null in a preview: somebody who builds courses opening a lesson on a
   * course they are not enrolled on — a draft, most often. Nothing they do in
   * a preview is recorded. See docs/DECISIONS.md 200.
   */
  enrollment: EnrollmentSchema.nullable(),
  progress: UnitProgressSchema.nullable(),
  previousUnitId: IdSchema.nullable(),
  nextUnitId: IdSchema.nullable(),
  /** Position in the flattened outline, for "Lesson 3 of 12". */
  index: z.number().int().nonnegative(),
  totalUnits: z.number().int().nonnegative(),
});
export type PlayerUnit = z.infer<typeof PlayerUnitSchema>;

/** The outline rail beside the player, and the course overview accordion. */
export const OutlineUnitSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  type: UnitSchema.shape.type,
  estimatedMinutes: z.number().int().positive(),
  status: z.enum(["not-started", "in-progress", "completed", "locked"]),
});
export type OutlineUnit = z.infer<typeof OutlineUnitSchema>;

export const OutlineSectionSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  units: z.array(OutlineUnitSchema),
});
export type OutlineSection = z.infer<typeof OutlineSectionSchema>;

export const CourseOutlineSchema = z.object({
  courseId: IdSchema,
  sections: z.array(OutlineSectionSchema),
});
export type CourseOutline = z.infer<typeof CourseOutlineSchema>;

/** The completion celebration's payload. */
export const CourseCompletionSchema = z.object({
  courseTitle: z.string().min(1),
  minutesSpent: z.number().int().nonnegative(),
  pointsEarned: z.number().int().nonnegative(),
  badgeEarnedName: z.string().nullable(),
  certificateId: IdSchema.nullable(),
  nextCourse: CourseSummarySchema.nullable(),
});
export type CourseCompletion = z.infer<typeof CourseCompletionSchema>;

/** The user detail screen in admin. */
export const UserDetailSchema = z.object({
  user: UserSummarySchema,
  /**
   * Not on UserSummary, which is shared with learner-facing screens that have
   * no business knowing. The admin screen needs it to offer Deactivate or
   * Reactivate rather than guessing.
   */
  status: UserStatusSchema,
  groupNames: z.array(z.string()),
  enrollments: z.array(EnrolledCourseSchema),
  certificateCount: z.number().int().nonnegative(),
  pointsTotal: z.number().int().nonnegative(),
  lastActiveAt: IsoDateTimeSchema.nullable(),
});
export type UserDetail = z.infer<typeof UserDetailSchema>;
