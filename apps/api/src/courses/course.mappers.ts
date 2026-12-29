import {
  CourseDetailSchema,
  CourseSchema,
  CourseSummarySchema,
  SectionSchema,
  UnitContentSchema,
  CompletionCriteriaSchema,
  withheldContent,
  type Course,
  type CourseDetail,
  type CourseSummary,
  type Section,
} from "@corelearn/contracts";

import { iso } from "../common/mappers.js";

/**
 * Course rows to course contracts.
 *
 * Two things here are not simple column copies.
 *
 * `content` and `completionCriteria` come back from jsonb as `unknown`, so
 * they are parsed rather than asserted. That is the boundary where a hand-
 * edited row or an older shape would otherwise flow silently into a response
 * and fail somewhere confusing.
 *
 * `isLocked` is worked out by whoever has the learner's progress, and passed
 * in: true only on a course whose lessons open in order, for a lesson whose
 * turn has not come. An author's view of a course has nothing locked.
 * DECISIONS 267.
 *
 * So is `withheld`: the lessons whose content this reader may not have yet.
 * Each keeps its title and place, and its content is `withheldContent`, the
 * same shape with nothing of the lesson in it. DECISIONS 315.
 */

export const COURSE_SELECT = {
  id: true,
  tenantId: true,
  title: true,
  slug: true,
  summary: true,
  description: true,
  coverImageUrl: true,
  category: true,
  stage: true,
  level: true,
  status: true,
  visibility: true,
  estimatedMinutes: true,
  unitCount: true,
  completionRule: true,
  certificateTemplateId: true,
  dueInDays: true,
  lessonsInOrder: true,
  createdAt: true,
  updatedAt: true,
  instructors: { select: { userId: true } },
  prerequisites: { select: { prerequisiteId: true } },
} as const;

export const COURSE_SUMMARY_SELECT = {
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
} as const;

type CourseRow = {
  id: string;
  tenantId: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  coverImageUrl: string | null;
  category: string;
  stage: string | null;
  level: string | null;
  status: Course["status"];
  visibility: Course["visibility"];
  estimatedMinutes: number;
  unitCount: number;
  completionRule: Course["completionRule"];
  certificateTemplateId: string | null;
  dueInDays: number | null;
  lessonsInOrder: boolean;
  createdAt: Date;
  updatedAt: Date;
  instructors: { userId: string }[];
  prerequisites: { prerequisiteId: string }[];
};

export function toCourse(row: CourseRow): Course {
  return CourseSchema.parse({
    id: row.id,
    tenantId: row.tenantId,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    description: row.description,
    coverImageUrl: row.coverImageUrl,
    category: row.category,
    stage: row.stage,
    level: row.level,
    status: row.status,
    visibility: row.visibility,
    estimatedMinutes: row.estimatedMinutes,
    instructorIds: row.instructors.map((link) => link.userId),
    prerequisiteCourseIds: row.prerequisites.map((link) => link.prerequisiteId),
    completionRule: row.completionRule,
    certificateTemplateId: row.certificateTemplateId,
    dueInDays: row.dueInDays,
    lessonsInOrder: row.lessonsInOrder,
    unitCount: row.unitCount,
    updatedAt: iso(row.updatedAt),
    createdAt: iso(row.createdAt),
  });
}

type CourseSummaryRow = Pick<
  CourseRow,
  | "id"
  | "title"
  | "slug"
  | "summary"
  | "coverImageUrl"
  | "category"
  | "stage"
  | "level"
  | "status"
  | "visibility"
  | "estimatedMinutes"
  | "unitCount"
  | "certificateTemplateId"
  | "updatedAt"
>;

export function toCourseSummary(row: CourseSummaryRow): CourseSummary {
  return CourseSummarySchema.parse({
    id: row.id,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    coverImageUrl: row.coverImageUrl,
    category: row.category,
    stage: row.stage,
    level: row.level,
    status: row.status,
    visibility: row.visibility,
    estimatedMinutes: row.estimatedMinutes,
    unitCount: row.unitCount,
    certificateTemplateId: row.certificateTemplateId,
    updatedAt: iso(row.updatedAt),
  });
}

export const SECTION_SELECT = {
  id: true,
  courseId: true,
  title: true,
  order: true,
  units: {
    orderBy: { order: "asc" },
    select: {
      id: true,
      sectionId: true,
      title: true,
      order: true,
      type: true,
      estimatedMinutes: true,
      content: true,
      completionCriteria: true,
      countsTowardCompletion: true,
    },
  },
} as const;

type UnitRow = {
  id: string;
  sectionId: string;
  title: string;
  order: number;
  type: string;
  estimatedMinutes: number;
  content: unknown;
  completionCriteria: unknown;
  countsTowardCompletion: boolean;
};

type SectionRow = {
  id: string;
  courseId: string;
  title: string;
  order: number;
  units: UnitRow[];
};

const NOTHING_LOCKED: ReadonlySet<string> = new Set();

export function toSection(
  row: SectionRow,
  locked: ReadonlySet<string> = NOTHING_LOCKED,
  withheld: ReadonlySet<string> = NOTHING_LOCKED,
): Section {
  return SectionSchema.parse({
    id: row.id,
    courseId: row.courseId,
    title: row.title,
    order: row.order,
    units: row.units.map((unit) => {
      // Parsed, not asserted: jsonb comes back as unknown, and this is the
      // boundary where a row written by an older version of the schema should
      // fail loudly rather than flow on.
      const content = UnitContentSchema.parse(unit.content);
      return {
        id: unit.id,
        sectionId: unit.sectionId,
        title: unit.title,
        order: unit.order,
        type: unit.type,
        estimatedMinutes: unit.estimatedMinutes,
        content: withheld.has(unit.id) ? withheldContent(content) : content,
        completionCriteria: CompletionCriteriaSchema.parse(unit.completionCriteria),
        countsTowardCompletion: unit.countsTowardCompletion,
        isLocked: locked.has(unit.id),
      };
    }),
  });
}

export function toCourseDetail(
  row: CourseRow & { sections: SectionRow[] },
  locked: ReadonlySet<string> = NOTHING_LOCKED,
  withheld: ReadonlySet<string> = NOTHING_LOCKED,
): CourseDetail {
  return CourseDetailSchema.parse({
    ...toCourse(row),
    sections: row.sections.map((section) => toSection(section, locked, withheld)),
  });
}
