import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  LearningPathSchema,
  PathDetailSchema,
  type LearningPath,
  type PathDetail,
  type SavePathRequest,
} from "@corelearn/contracts";

import { abilityFor, asPath } from "../auth/permissions.js";
import { taughtBy } from "../auth/teaching.js";
import { assertOwnTemplate } from "../certificates/certificates.service.js";
import { conflict, forbidden, notFound } from "../common/api-error.js";
import { iso } from "../common/mappers.js";
import { COURSE_SUMMARY_SELECT, toCourseSummary } from "../courses/course.mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { CourseFinish } from "../progress/course-finish.service.js";
import { RequestContext } from "../tenancy/request-context.js";

const PATH_SELECT = {
  id: true,
  tenantId: true,
  title: true,
  slug: true,
  description: true,
  coverImageUrl: true,
  enforceOrder: true,
  certificateTemplateId: true,
  createdAt: true,
  courses: { orderBy: { order: "asc" }, select: { courseId: true, order: true } },
} as const;

type PathRow = {
  id: string;
  tenantId: string;
  title: string;
  slug: string;
  description: string;
  coverImageUrl: string | null;
  enforceOrder: boolean;
  certificateTemplateId: string | null;
  createdAt: Date;
  courses: { courseId: string; order: number }[];
};

function toPath(row: PathRow): LearningPath {
  return LearningPathSchema.parse({
    id: row.id,
    tenantId: row.tenantId,
    title: row.title,
    slug: row.slug,
    description: row.description,
    coverImageUrl: row.coverImageUrl,
    // Position in the array is the step number, which is why the query orders
    // by the column that holds it.
    courseIds: row.courses.map((link) => link.courseId),
    enforceOrder: row.enforceOrder,
    certificateTemplateId: row.certificateTemplateId,
    createdAt: iso(row.createdAt),
  });
}

@Injectable()
export class PathsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly finish: CourseFinish,
  ) {}

  async list(): Promise<LearningPath[]> {
    /*
     * Learners browse this list too, so it is narrowed only when asked from
     * the instructor area, to the paths the person made — not by role, which
     * would leave an instructor browsing as a learner seeing only their own.
     * DECISIONS 216.
     */
    const session = this.context.session();
    const mine = session && this.context.teachingView() ? session.userId : null;

    const rows = await this.prisma.scoped.learningPath.findMany({
      ...(mine === null ? {} : { where: { createdById: mine } }),
      select: PATH_SELECT,
      orderBy: { title: "asc" },
    });

    return rows.map(toPath);
  }

  bySlug(slug: string): Promise<PathDetail> {
    return this.detail({ slug });
  }

  byId(pathId: string): Promise<PathDetail> {
    return this.detail({ id: pathId });
  }

  /**
   * The journey view: each course as a step, with where the viewer is on it.
   *
   * Status is per person, which is why this is not part of LearningPath — two
   * learners looking at the same path see different steps unlocked.
   */
  private async detail(where: { id: string } | { slug: string }): Promise<PathDetail> {
    const session = this.context.session();

    return this.prisma.transaction(async (tx) => {
      const path = await tx.learningPath.findFirst({
        where,
        select: PATH_SELECT,
      });

      if (!path) throw notFound("That path");

      const courseIds = path.courses.map((link) => link.courseId);

      const [courses, enrollments] = await Promise.all([
        tx.course.findMany({
          where: { id: { in: courseIds } },
          select: COURSE_SUMMARY_SELECT,
        }),
        session
          ? tx.enrollment.findMany({
              where: { userId: session.userId, courseId: { in: courseIds } },
              select: {
                courseId: true,
                status: true,
                progressPercent: true,
                minutesRemaining: true,
              },
            })
          : [],
      ]);

      const courseById = new Map(courses.map((course) => [course.id, course]));
      const enrolmentByCourse = new Map(
        enrollments.map((enrollment) => [enrollment.courseId, enrollment]),
      );

      /*
       * The current step is the first one not finished. Everything before it
       * is done; everything after it is available, or locked when the path
       * insists on order.
       */
      const doneUpTo = path.courses.findIndex(
        (link) => enrolmentByCourse.get(link.courseId)?.status !== "COMPLETED",
      );
      const currentIndex = doneUpTo === -1 ? path.courses.length : doneUpTo;

      const steps = path.courses.flatMap((link, index) => {
        const course = courseById.get(link.courseId);

        // A course removed from the catalogue leaves a step with nothing to
        // show. Dropping it beats rendering a hole.
        if (!course) return [];

        const enrollment = enrolmentByCourse.get(link.courseId);

        const status =
          enrollment?.status === "COMPLETED"
            ? "COMPLETED"
            : index === currentIndex
              ? "CURRENT"
              : path.enforceOrder && index > currentIndex
                ? "LOCKED"
                : "AVAILABLE";

        return [
          {
            course: toCourseSummary(course),
            status,
            progressPercent: enrollment?.progressPercent ?? 0,
            /*
             * The course's own estimate when nobody is enrolled, rather than
             * zero — "0 minutes left" on a course you have not started reads
             * as "nothing to do".
             */
            minutesRemaining: enrollment?.minutesRemaining ?? course.estimatedMinutes,
          },
        ];
      });

      return PathDetailSchema.parse({
        ...toPath(path),
        steps,
        completedCount: steps.filter((step) => step.status === "COMPLETED").length,
        totalMinutesRemaining: steps
          .filter((step) => step.status !== "COMPLETED")
          .reduce((sum, step) => sum + step.minutesRemaining, 0),
      });
    });
  }

  /** Null `pathId` creates; an id edits the path it names. */
  async save(input: SavePathRequest): Promise<LearningPath> {
    const tenantId = this.context.tenantId();
    const session = this.context.requireSession();
    const teacher = this.context.teacherId();

    return this.prisma.transaction(async (tx) => {
      const existing = input.pathId
        ? await tx.learningPath.findUnique({
            where: { id: input.pathId },
            select: { slug: true, createdById: true },
          })
        : null;
      if (input.pathId && !existing) throw notFound("That path");
      if (existing) this.assertCanManage(existing);

      // An instructor's path is made of the courses they teach. DECISIONS 216.
      if (teacher !== null && input.courseIds.length > 0) {
        const taught = await tx.course.count({
          where: { id: { in: input.courseIds }, ...taughtBy(teacher) },
        });
        if (taught !== new Set(input.courseIds).size) throw forbidden();
      }

      const slug = existing ? existing.slug : await this.uniqueSlug(tx, input.title);

      if (input.courseIds.length !== new Set(input.courseIds).size) {
        throw conflict("A path cannot contain the same course twice.");
      }

      await assertOwnTemplate(tx, input.certificateTemplateId);

      const pathId = input.pathId
        ? (
            await tx.learningPath.update({
              where: { id: input.pathId },
              data: {
                title: input.title,
                description: input.description,
                enforceOrder: input.enforceOrder,
                certificateTemplateId: input.certificateTemplateId,
              },
              select: { id: true },
            })
          ).id
        : (
            await tx.learningPath.create({
              data: {
                tenantId,
                title: input.title,
                slug,
                description: input.description,
                coverImageUrl: null,
                enforceOrder: input.enforceOrder,
                certificateTemplateId: input.certificateTemplateId,
                createdById: session.userId,
              },
              select: { id: true },
            })
          ).id;

      /*
       * The course list is replaced rather than diffed, for the same reason a
       * group's membership is: the builder edits the whole sequence on one
       * screen, and "these are the steps now, in this order" is one edit
       * instead of three that can half-fail.
       */
      await tx.pathCourse.deleteMany({ where: { pathId } });

      if (input.courseIds.length > 0) {
        const found = await tx.course.count({ where: { id: { in: input.courseIds } } });

        // A course from another organisation simply is not found, and creating
        // the link row would fail on a foreign key with a message nobody can
        // act on.
        if (found !== input.courseIds.length) throw notFound("One of those courses");

        await tx.pathCourse.createMany({
          data: input.courseIds.map((courseId, order) => ({
            pathId,
            courseId,
            tenantId,
            order,
          })),
        });
      }

      // Anybody who has already finished every course on it earns its
      // certificate now, rather than never. DECISIONS 245.
      await this.finish.awardPath(tx, { pathId, now: new Date() });

      const saved = await tx.learningPath.findUniqueOrThrow({
        where: { id: pathId },
        select: PATH_SELECT,
      });

      return toPath(saved);
    });
  }

  async remove(pathId: string): Promise<void> {
    const path = await this.prisma.scoped.learningPath.findUnique({
      where: { id: pathId },
      select: { createdById: true },
    });
    if (!path) throw notFound("That path");
    this.assertCanManage(path);

    const deleted = await this.prisma.scoped.learningPath.deleteMany({
      where: { id: pathId },
    });

    if (deleted.count === 0) throw notFound("That path");
  }

  /** An instructor manages the paths they made; an administrator, any. */
  private assertCanManage(path: { createdById: string | null }): void {
    const session = this.context.requireSession();
    const ability = abilityFor({ id: session.userId, role: session.role });
    if (!ability.can("manage", asPath({ createdById: path.createdById }))) {
      throw forbidden();
    }
  }

  private async uniqueSlug(tx: Prisma.TransactionClient, title: string): Promise<string> {
    const base =
      title
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "path";

    for (let suffix = 0; suffix < 50; suffix += 1) {
      const candidate = suffix === 0 ? base : `${base}-${String(suffix + 1)}`;
      const taken = await tx.learningPath.findFirst({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!taken) return candidate;
    }

    throw conflict("There are already fifty paths with names like that one.");
  }
}
