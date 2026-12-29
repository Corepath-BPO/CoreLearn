import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  CourseOutlineSchema,
  type CatalogParams,
  type CourseDetail,
  type CourseListParams,
  type CourseOutline,
  type CourseStagesAndLevels,
  type CourseSummary,
  type Paginated,
} from "@corelearn/contracts";

import { notFound } from "../common/api-error.js";
import { decodeCursor, paginate } from "../common/pagination.js";
import { assertCanEditCourse } from "../auth/course-access.js";
import { COURSE_EDITING } from "../auth/permissions.js";
import { coursesFor } from "../auth/teaching.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { lessonLocks, NO_LOCKS } from "../progress/lesson-locks.js";
import { unreadyUnitIds } from "../progress/unit-readiness.js";
import { RequestContext } from "../tenancy/request-context.js";
import {
  COURSE_SELECT,
  COURSE_SUMMARY_SELECT,
  SECTION_SELECT,
  toCourseDetail,
  toCourseSummary,
} from "./course.mappers.js";

/**
 * Reading courses.
 *
 * Two list endpoints, deliberately, rather than one with a flag. `list` is the
 * admin table: every course including drafts and archived ones, filterable by
 * status. `catalog` is what a learner browses: published, visible, and never
 * anything else — the difference is not a parameter somebody can forget to
 * pass.
 *
 * Nothing here filters by tenant. That is not an omission; `prisma.scoped`
 * cannot see another tenant's rows, so adding `where: { tenantId }` would be
 * belt over a belt and would read as though the isolation lived here.
 */
@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
  ) {}

  async list(params: CourseListParams = {}): Promise<Paginated<CourseSummary>> {
    const page = decodeCursor(params.cursor, params.limit);

    const where: Prisma.CourseWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.category ? { category: params.category } : {}),
      ...(params.stage ? { stage: params.stage } : {}),
      ...(params.level ? { level: params.level } : {}),
      ...(params.instructorId
        ? { instructors: { some: { userId: params.instructorId } } }
        : {}),
      ...searchFilter(params.search),
      // An instructor's list is the courses they teach. DECISIONS 216.
      AND: [coursesFor(this.context.teacherId())],
    };

    const [rows, total] = await Promise.all([
      this.prisma.scoped.course.findMany({
        where,
        select: COURSE_SUMMARY_SELECT,
        orderBy: listOrder(params.sort),
        skip: page.skip,
        take: page.take,
      }),
      this.prisma.scoped.course.count({ where }),
    ]);

    return paginate(rows.map(toCourseSummary), total, page);
  }

  async catalog(params: CatalogParams = {}): Promise<Paginated<CourseSummary>> {
    const page = decodeCursor(params.cursor, params.limit);

    const where: Prisma.CourseWhereInput = {
      // Not a default a caller can override. A draft course appearing in the
      // catalogue is an author's unfinished work shown to their colleagues.
      status: "PUBLISHED",
      visibility: "CATALOG",
      ...(params.category ? { category: params.category } : {}),
      ...(params.level ? { level: params.level } : {}),
      ...(params.hasCertificate === true ? { certificateTemplateId: { not: null } } : {}),
      ...(params.hasCertificate === false ? { certificateTemplateId: null } : {}),
      ...durationFilter(params.duration),
      ...searchFilter(params.search),
    };

    const [rows, total] = await Promise.all([
      this.prisma.scoped.course.findMany({
        where,
        select: COURSE_SUMMARY_SELECT,
        orderBy: [{ title: "asc" }],
        skip: page.skip,
        take: page.take,
      }),
      this.prisma.scoped.course.count({ where }),
    ]);

    return paginate(rows.map(toCourseSummary), total, page);
  }

  /** The filter chips on the catalogue, from what actually exists. */
  async categories(): Promise<string[]> {
    const rows = await this.prisma.scoped.course.findMany({
      where: { status: "PUBLISHED", visibility: "CATALOG" },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    });

    return rows.map((row) => row.category);
  }

  /**
   * The catalogue's Level filter: the levels its courses use, and no others,
   * so picking one never finds nothing. Alphabetical, like `stagesAndLevels`;
   * the screen puts the suggested ones first. DECISIONS 277.
   */
  async catalogLevels(): Promise<string[]> {
    const rows = await this.prisma.scoped.course.findMany({
      where: { status: "PUBLISHED", visibility: "CATALOG", level: { not: null } },
      select: { level: true },
      distinct: ["level"],
      orderBy: { level: "asc" },
    });

    return rows.flatMap((row) => (row.level === null ? [] : [row.level]));
  }

  /**
   * Every category any course here uses — drafts, archived and hidden ones
   * included. The admin side filters and suggests from this; the catalogue's
   * list above would leave out a category whose only course is a draft.
   */
  async allCategories(): Promise<string[]> {
    const rows = await this.prisma.scoped.course.findMany({
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    });

    return rows.map((row) => row.category);
  }

  /**
   * Every stage and every level any course here uses, drafts included, for
   * the same reason as `allCategories`. Alphabetical: the journey order of
   * the suggested ones is the screen's business. DECISIONS 272.
   */
  async stagesAndLevels(): Promise<CourseStagesAndLevels> {
    const [stages, levels] = await Promise.all([
      this.prisma.scoped.course.findMany({
        where: { stage: { not: null } },
        select: { stage: true },
        distinct: ["stage"],
        orderBy: { stage: "asc" },
      }),
      this.prisma.scoped.course.findMany({
        where: { level: { not: null } },
        select: { level: true },
        distinct: ["level"],
        orderBy: { level: "asc" },
      }),
    ]);

    return {
      stages: stages.flatMap((row) => (row.stage === null ? [] : [row.stage])),
      levels: levels.flatMap((row) => (row.level === null ? [] : [row.level])),
    };
  }

  /** Learner-facing: slugs are what appear in a learner's address bar. */
  async bySlug(slug: string): Promise<CourseDetail> {
    const row = await this.prisma.scoped.course.findFirst({
      where: { slug },
      select: {
        ...COURSE_SELECT,
        sections: { orderBy: { order: "asc" }, select: SECTION_SELECT },
      },
    });

    // A draft is for the people building it — the builder's Preview — and does
    // not exist for anybody else. DECISIONS 204.
    if (!row || (row.status === "DRAFT" && !this.buildsCourses())) {
      throw notFound("That course");
    }

    /*
     * A learner sees only the lessons that are ready; somebody who builds
     * courses and is not on this one is previewing, and sees all of it.
     * DECISIONS 233.
     */
    const session = this.context.requireSession();
    const enrolled = await this.prisma.scoped.enrollment.findUnique({
      where: { userId_courseId: { userId: session.userId, courseId: row.id } },
      select: { id: true },
    });
    if (!this.buildsCourses() || enrolled) {
      const [unready, locks] = await this.prisma.transaction(async (tx) => [
        await unreadyUnitIds(tx, [row.id]),
        enrolled
          ? await lessonLocks(tx, { courseId: row.id, enrollmentId: enrolled.id })
          : NO_LOCKS,
      ]);
      const sections = withoutUnits(row.sections, unready);
      /*
       * What a learner may not read yet comes without its content: a lesson
       * that has not opened for them, and every lesson of an assigned-only
       * course they are not on, which is for the people it was given to. A
       * catalogue course is open to anybody here, so its overview shows all
       * of it before they join. DECISIONS 315.
       */
      const withheld =
        !enrolled && row.visibility === "ASSIGNED_ONLY"
          ? new Set(sections.flatMap((section) => section.units.map((unit) => unit.id)))
          : locks.locked;
      return toCourseDetail({ ...row, sections }, locks.locked, withheld);
    }

    return toCourseDetail(row);
  }

  /** Whoever is asking can make or change courses, and so may see drafts. */
  private buildsCourses(): boolean {
    const permissions = this.context.requireSession().permissions;
    return COURSE_EDITING.some((permission) => permissions.includes(permission));
  }

  /**
   * Admin-facing: the builder works in ids, because a slug can be edited.
   *
   * Everything, unfiltered — drafts, unready lessons, locked ones — so only
   * for somebody who may edit this course: an administrator, or an instructor
   * who teaches it.
   */
  async byId(courseId: string): Promise<CourseDetail> {
    const row = await this.prisma.transaction(async (tx) => {
      await assertCanEditCourse(tx, this.context.requireSession(), courseId);
      return tx.course.findUnique({
        where: { id: courseId },
        select: {
          ...COURSE_SELECT,
          sections: { orderBy: { order: "asc" }, select: SECTION_SELECT },
        },
      });
    });

    if (!row) throw notFound("That course");
    return toCourseDetail(row);
  }

  /**
   * The outline rail, with each unit's status for whoever is asking.
   *
   * Status is per-person, which is why this is not part of CourseDetail: two
   * learners looking at the same course see different rails, and a response
   * that cached would be wrong for one of them.
   */
  async outline(courseId: string): Promise<CourseOutline> {
    const session = this.context.session();

    const [course, enrollment] = await Promise.all([
      this.prisma.scoped.course.findUnique({
        where: { id: courseId },
        select: {
          id: true,
          status: true,
          sections: { orderBy: { order: "asc" }, select: SECTION_SELECT },
        },
      }),
      session
        ? this.prisma.scoped.enrollment.findUnique({
            where: { userId_courseId: { userId: session.userId, courseId } },
            select: { id: true },
          })
        : null,
    ]);

    // A draft is for the people building it, as in `bySlug`. DECISIONS 204.
    if (!course || (course.status === "DRAFT" && !(session && this.buildsCourses()))) {
      throw notFound("That course");
    }

    const progress = enrollment
      ? await this.prisma.scoped.unitProgress.findMany({
          where: { enrollmentId: enrollment.id },
          select: { unitId: true, status: true },
        })
      : [];

    const byUnit = new Map(progress.map((row) => [row.unitId, row.status]));

    // The rail a learner on the course sees leaves out lessons still being
    // written, and shows the ones not open yet as locked; an author previewing
    // it sees everything, open. DECISIONS 233, 267.
    const [unready, locks] = enrollment
      ? await this.prisma.transaction(async (tx) => [
          await unreadyUnitIds(tx, [course.id]),
          await lessonLocks(tx, { courseId: course.id, enrollmentId: enrollment.id }),
        ])
      : [new Set<string>(), NO_LOCKS];

    return CourseOutlineSchema.parse({
      courseId: course.id,
      sections: withoutUnits(course.sections, unready).map((section) => ({
        id: section.id,
        title: section.title,
        units: section.units.map((unit) => ({
          id: unit.id,
          title: unit.title,
          type: unit.type,
          estimatedMinutes: unit.estimatedMinutes,
          status: locks.locked.has(unit.id)
            ? "locked"
            : outlineStatus(byUnit.get(unit.id)),
        })),
      })),
    });
  }
}

/**
 * The sections with the given lessons taken out, and any section left with
 * none taken out too — a heading over nothing is not something to show.
 */
function withoutUnits<S extends { units: { id: string }[] }>(
  sections: S[],
  hidden: Set<string>,
): S[] {
  if (hidden.size === 0) return sections;
  return sections
    .map((section) => ({
      ...section,
      units: section.units.filter((unit) => !hidden.has(unit.id)),
    }))
    .filter((section) => section.units.length > 0);
}

/** A lesson's own progress; whether it is locked is decided before this. */
function outlineStatus(
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | undefined,
): "not-started" | "in-progress" | "completed" {
  switch (status) {
    case "COMPLETED":
      return "completed";
    case "IN_PROGRESS":
      return "in-progress";
    default:
      return "not-started";
  }
}

/**
 * Case-insensitive match across the two fields somebody would actually be
 * thinking of. Not the description: it is rich text, so a search for "safety"
 * would match every course whose body mentions it once.
 */
function searchFilter(search: string | undefined): Prisma.CourseWhereInput {
  const term = search?.trim();
  if (!term) return {};

  return {
    OR: [
      { title: { contains: term, mode: "insensitive" } },
      { summary: { contains: term, mode: "insensitive" } },
    ],
  };
}

function durationFilter(duration: CatalogParams["duration"]): Prisma.CourseWhereInput {
  switch (duration) {
    case "under-15":
      return { estimatedMinutes: { lt: 15 } };
    case "15-45":
      return { estimatedMinutes: { gte: 15, lte: 45 } };
    case "45-plus":
      return { estimatedMinutes: { gt: 45 } };
    default:
      return {};
  }
}

function listOrder(
  sort: CourseListParams["sort"],
): Prisma.CourseOrderByWithRelationInput[] {
  switch (sort) {
    case "title":
      return [{ title: "asc" }];
    case "enrolled":
      return [{ enrollments: { _count: "desc" } }, { title: "asc" }];
    case "updated":
    default:
      // Newest work first, which is what an author opening the list wants.
      // The id tiebreak keeps the order stable across pages when two courses
      // were touched in the same millisecond — without it, offset paging can
      // show the same row twice.
      return [{ updatedAt: "desc" }, { id: "asc" }];
  }
}
