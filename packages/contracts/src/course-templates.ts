import { z } from "zod";

import type { CompletionRule } from "./enums";
import type { PlannedLesson } from "./requests";
import { CourseLabelSchema, CourseDetailSchema } from "./course";
import { IdSchema } from "./primitives";

/**
 * What a new course can start from. DECISIONS 302.
 *
 * A template is an outline and a few settings, made in one go; everything in
 * it is an ordinary course afterwards, edited the ordinary way. The lessons
 * are the usual unfinished stand-ins, so the publish checklist still asks for
 * each to be written, and nothing a template makes is a new idea an author
 * has to learn first.
 *
 * The registry is here, beside the contracts, so the API builds what the mock
 * builds. "Policy to sign" and "Live training" join it once their features
 * exist (COR-3); until then they are not offered, not even greyed out.
 */

export const CourseTemplateIdSchema = z.enum(["SELF_PACED", "ONBOARDING"]);
export type CourseTemplateId = z.infer<typeof CourseTemplateIdSchema>;

export type CourseTemplate = {
  id: CourseTemplateId;
  name: string;
  /** One line, for the card that offers it. */
  description: string;
  /** Used when the author has not picked a category. */
  category: string;
  settings: {
    completionRule: CompletionRule;
    dueInDays: number | null;
    lessonsInOrder: boolean;
  };
  modules: readonly {
    title: string;
    /** The kinds the outline planner makes, so a template is an outline it could have. */
    lessons: readonly { title: string; type: PlannedLesson["type"] }[];
  }[];
  /**
   * Whether it also makes a learning path with the course as its first step,
   * for the path builder to take on from: an onboarding programme is usually
   * more than one course. Only for somebody who may make paths.
   */
  makesPath: boolean;
};

export const COURSE_TEMPLATES: Readonly<Record<CourseTemplateId, CourseTemplate>> = {
  SELF_PACED: {
    id: "SELF_PACED",
    name: "Self-paced course",
    description:
      "Lessons people work through on their own, with a short quiz at the end.",
    category: "General",
    // Today's defaults, and the quiz is a lesson like the rest: finishing it
    // means passing it.
    settings: { completionRule: "ALL_UNITS", dueInDays: null, lessonsInOrder: false },
    modules: [
      {
        title: "Introduction",
        lessons: [{ title: "Welcome", type: "TEXT" }],
      },
      {
        title: "The essentials",
        lessons: [{ title: "First lesson", type: "TEXT" }],
      },
      {
        title: "Check your understanding",
        lessons: [{ title: "Final quiz", type: "QUIZ" }],
      },
    ],
    makesPath: false,
  },
  ONBOARDING: {
    id: "ONBOARDING",
    name: "Onboarding programme",
    description: "A new starter's first weeks, in order, due two weeks after they start.",
    category: "Onboarding",
    settings: { completionRule: "ALL_UNITS", dueInDays: 14, lessonsInOrder: true },
    modules: [
      {
        title: "Welcome",
        lessons: [
          { title: "Welcome to the team", type: "TEXT" },
          { title: "Who's who", type: "TEXT" },
        ],
      },
      {
        title: "How we work",
        lessons: [
          { title: "Our tools", type: "TEXT" },
          { title: "Policies to know", type: "TEXT" },
        ],
      },
      {
        title: "Your first week",
        lessons: [{ title: "What happens next", type: "TEXT" }],
      },
    ],
    makesPath: true,
  },
};

export const CreateCourseFromTemplateRequestSchema = z.object({
  template: CourseTemplateIdSchema,
  title: z.string().min(1, "Give the course a title"),
  /** Left out, the template's own. */
  category: z.string().min(1).optional(),
  stage: CourseLabelSchema.nullable().optional(),
  level: CourseLabelSchema.nullable().optional(),
});
export type CreateCourseFromTemplateRequest = z.infer<
  typeof CreateCourseFromTemplateRequestSchema
>;

export const CreatedFromTemplateSchema = z.object({
  course: CourseDetailSchema,
  /**
   * The learning path made for it, which the builder hands over to; null for
   * a template that makes none, or an author who may not make paths.
   */
  pathId: IdSchema.nullable(),
});
export type CreatedFromTemplate = z.infer<typeof CreatedFromTemplateSchema>;
