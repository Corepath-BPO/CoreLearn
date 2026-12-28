import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  EnrolPreviewSchema,
  type EnrolPreview,
  type EnrolRequest,
  type EnrolledCourse,
  type Enrollment,
  type EnrollmentListParams,
  type Paginated,
} from "@corelearn/contracts";

import { assertTeaches, coursesFor, taughtBy } from "../auth/teaching.js";
import { forbidden, notAllowed, notFound } from "../common/api-error.js";
import { decodeCursor, paginate } from "../common/pagination.js";
import { COURSE_SUMMARY_SELECT } from "../courses/course.mappers.js";
import { NotifyService } from "../notify/notify.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { unreadyUnitIds } from "../progress/unit-readiness.js";
import { logActivities, logActivity } from "../reports/activity-log.js";
import { EnrollmentRollup } from "../progress/rollup.service.js";
import { assertOwn } from "../tenancy/own-records.js";
import { RequestContext } from "../tenancy/request-context.js";
import {
  ENROLLMENT_SELECT,
  toEnrolledCourse,
  toEnrollment,
} from "./enrollment.mappers.js";

const DAY_MS = 86_400_000;

@Injectable()
export class EnrollmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly rollup: EnrollmentRollup,
    private readonly notify: NotifyService,
  ) {}

  async list(params: EnrollmentListParams = {}): Promise<Paginated<Enrollment>> {
    const page = decodeCursor(params.cursor, params.limit);

    const where: Prisma.EnrollmentWhereInput = {
      ...(params.courseId ? { courseId: params.courseId } : {}),
      ...(params.userId ? { userId: params.userId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.groupId
        ? { user: { groupMemberships: { some: { groupId: params.groupId } } } }
        : {}),
      // An instructor's enrolments are the ones on their courses. DECISIONS 216.
      course: coursesFor(this.context.teacherId()),
    };

    const [rows, total] = await Promise.all([
      this.prisma.scoped.enrollment.findMany({
        where,
        select: ENROLLMENT_SELECT,
        orderBy: [{ enrolledAt: "desc" }, { id: "asc" }],
        skip: page.skip,
        take: page.take,
      }),
      this.prisma.scoped.enrollment.count({ where }),
    ]);

    return paginate(rows.map(toEnrollment), total, page);
  }

  /**
   * The viewer's own enrolment on one course, or null.
   *
   * Null rather than a 404: "you are not enrolled" is a normal state of the
   * course overview page, which uses it to decide between Continue and Enrol.
   */
  async forCourse(courseSlug: string): Promise<EnrolledCourse | null> {
    const session = this.context.requireSession();

    const course = await this.prisma.scoped.course.findFirst({
      where: { slug: courseSlug },
      select: COURSE_SUMMARY_SELECT,
    });

    if (!course) throw notFound("That course");

    return this.prisma.transaction(async (tx) => {
      const enrollment = await tx.enrollment.findUnique({
        where: { userId_courseId: { userId: session.userId, courseId: course.id } },
        select: ENROLLMENT_SELECT,
      });

      if (!enrollment) return null;

      const nextUnit = await this.rollup.nextUnit(tx, enrollment.id, course.id);
      return toEnrolledCourse({ enrollment, course, nextUnit });
    });
  }

  /**
   * A learner enrolling themselves from the catalogue.
   *
   * Three things have to be true, and they are checked in this order because
   * each one tells the learner something different: the organisation allows
   * self-enrolment at all, the course is one they are allowed to see, and
   * they are not already on it.
   */
  async selfEnrol(courseId: string): Promise<EnrolledCourse> {
    const session = this.context.requireSession();

    return this.prisma.transaction(async (tx) => {
      const tenant = await tx.tenant.findUniqueOrThrow({
        where: { id: session.tenantId },
        select: { selfEnrolmentEnabled: true },
      });

      if (!tenant.selfEnrolmentEnabled) {
        throw notAllowed(
          "Your organisation enrols people on courses rather than letting them join directly.",
        );
      }

      const course = await tx.course.findUnique({
        where: { id: courseId },
        select: { ...COURSE_SUMMARY_SELECT, dueInDays: true },
      });

      /*
       * A course that is a draft, archived, or not in the catalogue is "no
       * such course" from here rather than "you may not have that". A learner
       * has no way to know an unpublished course exists, and an error that
       * distinguishes the two would tell them.
       */
      if (course?.status !== "PUBLISHED" || course.visibility !== "CATALOG") {
        throw notFound("That course");
      }

      const existing = await tx.enrollment.findUnique({
        where: { userId_courseId: { userId: session.userId, courseId } },
        select: ENROLLMENT_SELECT,
      });

      if (existing) {
        // Not an error. Pressing Enrol twice, or on two tabs, should leave
        // somebody enrolled once rather than showing them a failure.
        const nextUnit = await this.rollup.nextUnit(tx, existing.id, courseId);
        return toEnrolledCourse({ enrollment: existing, course, nextUnit });
      }

      const created = await tx.enrollment.create({
        data: {
          tenantId: session.tenantId,
          userId: session.userId,
          courseId,
          source: "SELF",
          status: "NOT_STARTED",
          progressPercent: 0,
          minutesRemaining: 0,
          unitsRemaining: 0,
          dueAt: dueDateFor(course.dueInDays),
        },
        select: ENROLLMENT_SELECT,
      });

      // Fills in minutesRemaining and unitsRemaining, which are zero above
      // because they are the outline's business rather than this method's.
      await this.rollup.recompute(tx, created.id);

      await logActivity(tx, {
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "ENROLLED",
        targetType: "COURSE",
        targetId: courseId,
        summary: `enrolled on ${course.title}`,
      });

      const fresh = await tx.enrollment.findUniqueOrThrow({
        where: { id: created.id },
        select: ENROLLMENT_SELECT,
      });

      const nextUnit = await this.rollup.nextUnit(tx, created.id, courseId);
      return toEnrolledCourse({ enrollment: fresh, course, nextUnit });
    });
  }

  /** What the enrolment wizard shows before anybody presses Confirm. */
  async preview(input: EnrolRequest): Promise<EnrolPreview> {
    const { courseIds, learnerIds, existing } = await this.prisma.transaction(
      async (tx) => {
        const expanded = await this.expand(input, tx);
        const count = await tx.enrollment.count({
          where: {
            courseId: { in: expanded.courseIds },
            userId: { in: expanded.learnerIds },
          },
        });
        return { ...expanded, existing: count };
      },
    );

    const combinations = courseIds.length * learnerIds.length;

    return EnrolPreviewSchema.parse({
      courseCount: input.courseIds.length,
      pathCount: input.pathIds.length,
      learnerCount: learnerIds.length,
      alreadyEnrolledCount: existing,
      newEnrollmentCount: Math.max(combinations - existing, 0),
    });
  }

  async create(input: EnrolRequest): Promise<{ created: number }> {
    return this.prisma.transaction(
      async (tx) => {
        const { created } = await this.enrolIn(tx, input);
        return { created };
      },
      // Enrolling a group of forty on six courses is 240 rows plus a rollup
      // each; the default ten seconds is not enough for that on a cold cache.
      { timeoutMs: 60_000, maxWaitMs: 10_000 },
    );
  }

  /**
   * The wizard's enrolment, inside the caller's transaction: the wizard's own,
   * or publishing's when a course is published and given to people in one
   * step (DECISIONS 302), where the course is published a statement earlier
   * in the same transaction.
   *
   * `emailed` is how many of the new enrolments are sent the "you have been
   * assigned" email, as `NotifyService.notify` decides it: active people who
   * have not switched it off.
   */
  async enrolIn(
    tx: Prisma.TransactionClient,
    input: EnrolRequest,
  ): Promise<{ created: number; emailed: number }> {
    const { courseIds, learnerIds } = await this.expand(input, tx);

    if (
      courseIds.length === 0 &&
      (input.courseIds.length > 0 || input.pathIds.length > 0)
    ) {
      throw notAllowed(
        "Nobody can be enrolled on a course until it is published. Publish it first.",
      );
    }
    if (courseIds.length === 0 || learnerIds.length === 0) {
      throw notAllowed("Choose at least one course and one person.");
    }

    const courses = await tx.course.findMany({
      where: { id: { in: courseIds } },
      select: { id: true, title: true, dueInDays: true },
    });

    const explicitDue = input.dueAt === null ? null : new Date(input.dueAt);

    /*
     * How each person came to be on each course, for the "How" column:
     * through a group if they were not picked by name, through a path if
     * the course was not picked on its own, and by hand otherwise. Every
     * wizard enrolment used to say "manual", so a group's could not be
     * told apart later. See DECISIONS 254.
     */
    const pickedPeople = new Set<string>(input.userIds);
    const pickedCourses = new Set<string>(input.courseIds);
    const sourceOf = (userId: string, courseId: string) =>
      !pickedPeople.has(userId)
        ? ("GROUP" as const)
        : !pickedCourses.has(courseId)
          ? ("PATH" as const)
          : ("MANUAL" as const);

    const rows = courses.flatMap((course) =>
      learnerIds.map((userId) => ({
        tenantId: this.context.tenantId(),
        userId,
        courseId: course.id,
        source: sourceOf(userId, course.id),
        status: "NOT_STARTED" as const,
        progressPercent: 0,
        minutesRemaining: 0,
        unitsRemaining: 0,
        // An explicit date on the wizard wins; otherwise each course's
        // own "due N days after enrolment" applies, which is why this is
        // per course rather than one date for the batch.
        dueAt: explicitDue ?? dueDateFor(course.dueInDays),
      })),
    );

    /*
     * skipDuplicates, so re-running an enrolment over a group that has
     * grown by one person adds that person rather than failing on the
     * unique constraint for everybody else. That is the normal way this
     * screen gets used.
     */
    const created = await tx.enrollment.createManyAndReturn({
      data: rows,
      skipDuplicates: true,
      select: {
        id: true,
        userId: true,
        courseId: true,
        user: { select: { status: true, notifyCourseAssigned: true } },
      },
    });

    await logActivities(tx, enrolledEvents(this.context.tenantId(), created, courses));

    const fresh = await tx.enrollment.findMany({
      where: { courseId: { in: courseIds }, userId: { in: learnerIds } },
      select: { id: true },
    });

    for (const enrollment of fresh) {
      await this.rollup.recompute(tx, enrollment.id);
    }

    // Only the new ones. Somebody already on the course was told then.
    await this.notify.courseAssigned(
      tx,
      created.map((enrollment) => enrollment.id),
    );

    return {
      created: created.length,
      emailed: created.filter(
        ({ user }) => user.status === "ACTIVE" && user.notifyCourseAssigned,
      ).length,
    };
  }

  /**
   * A group's courses and paths for some of its members, inside the caller's
   * transaction. DECISIONS 234.
   *
   * What a group's "Everyone in this group takes" list means: whoever is in
   * the group is on those courses. So it runs when the list gains a course
   * (for everyone already in), and when the group gains a person (for its
   * whole list) — including somebody invited straight into it. It never
   * un-enrols: taking a course off the list, or a person out of the group,
   * leaves their enrolment and its progress where they are.
   *
   * Published courses only, as with the wizard (DECISIONS 204), and existing
   * enrolments are skipped rather than touched. The caller has already decided
   * this person may change the group, so there is no permission check here.
   */
  async enrolFromGroup(
    tx: Prisma.TransactionClient,
    input: {
      userIds: readonly string[];
      courseIds: readonly string[];
      pathIds: readonly string[];
    },
  ): Promise<number> {
    if (
      input.userIds.length === 0 ||
      (input.courseIds.length === 0 && input.pathIds.length === 0)
    ) {
      return 0;
    }

    const pathCourses =
      input.pathIds.length > 0
        ? await tx.pathCourse.findMany({
            where: { pathId: { in: [...input.pathIds] } },
            select: { courseId: true },
          })
        : [];
    const chosen = [
      ...new Set([...input.courseIds, ...pathCourses.map((row) => row.courseId)]),
    ];

    const courses = await tx.course.findMany({
      where: { id: { in: chosen }, status: "PUBLISHED" },
      select: { id: true, title: true, dueInDays: true },
    });
    if (courses.length === 0) return 0;

    const tenantId = this.context.tenantId();
    const userIds = [...new Set(input.userIds)];

    const created = await tx.enrollment.createManyAndReturn({
      data: courses.flatMap((course) =>
        userIds.map((userId) => ({
          tenantId,
          userId,
          courseId: course.id,
          source: "GROUP" as const,
          status: "NOT_STARTED" as const,
          progressPercent: 0,
          minutesRemaining: 0,
          unitsRemaining: 0,
          dueAt: dueDateFor(course.dueInDays),
        })),
      ),
      skipDuplicates: true,
      select: {
        id: true,
        userId: true,
        courseId: true,
        user: { select: { status: true } },
      },
    });

    await logActivities(tx, enrolledEvents(tenantId, created, courses));

    for (const enrollment of created) {
      await this.rollup.recompute(tx, enrollment.id);
    }

    /*
     * Told, as with any enrolment somebody else made — except a person who has
     * not accepted their invitation yet. Their invitation is the email; the
     * courses are waiting on their home page when they arrive.
     */
    await this.notify.courseAssigned(
      tx,
      created
        .filter((enrollment) => enrollment.user.status !== "INVITED")
        .map((enrollment) => enrollment.id),
    );

    return created.length;
  }

  /**
   * Wipes progress and starts the course again.
   *
   * The attempts and submissions are left alone deliberately — they are a
   * record of what somebody did, and a reset is "let me take this again", not
   * "pretend I never did".
   */
  async resetProgress(enrollmentId: string): Promise<Enrollment> {
    return this.prisma.transaction(async (tx) => {
      const enrollment = await tx.enrollment.findUnique({
        where: { id: enrollmentId },
        select: { id: true, courseId: true },
      });

      if (!enrollment) throw notFound("That enrolment");
      await assertTeaches(tx, this.context.teacherId(), enrollment.courseId);

      await tx.unitProgress.deleteMany({ where: { enrollmentId } });

      await tx.enrollment.update({
        where: { id: enrollmentId },
        data: {
          completedAt: null,
          lastUnitId: null,
          lastPositionSeconds: 0,
        },
      });

      await this.rollup.recompute(tx, enrollmentId);

      const fresh = await tx.enrollment.findUniqueOrThrow({
        where: { id: enrollmentId },
        select: ENROLLMENT_SELECT,
      });

      return toEnrollment(fresh);
    });
  }

  /**
   * Joins a page of enrolments to their courses and next units, in three
   * queries rather than three per row.
   *
   * Home shows a dozen of these and My Learning shows a page of them. The
   * obvious implementation — ask for the course, then walk the outline to
   * find the next unit, for each enrolment — is the N+1 that the
   * EnrolledCourse shape exists to avoid, and it would arrive back in the
   * API having been designed out of the contract.
   */
  async hydrate(
    tx: Prisma.TransactionClient,
    enrollments: { id: string; courseId: string }[],
  ): Promise<EnrolledCourse[]> {
    if (enrollments.length === 0) return [];

    const courseIds = [...new Set(enrollments.map((row) => row.courseId))];
    const enrollmentIds = enrollments.map((row) => row.id);

    const [full, courses, units, completed, unready] = await Promise.all([
      tx.enrollment.findMany({
        where: { id: { in: enrollmentIds } },
        select: ENROLLMENT_SELECT,
      }),
      tx.course.findMany({
        where: { id: { in: courseIds } },
        select: COURSE_SUMMARY_SELECT,
      }),
      tx.unit.findMany({
        where: { section: { courseId: { in: courseIds } } },
        select: {
          id: true,
          title: true,
          section: { select: { courseId: true, order: true } },
          order: true,
        },
        orderBy: [{ section: { order: "asc" } }, { order: "asc" }],
      }),
      tx.unitProgress.findMany({
        where: { enrollmentId: { in: enrollmentIds }, status: "COMPLETED" },
        select: { enrollmentId: true, unitId: true },
      }),
      // Not "next up" while it is still being written. DECISIONS 233.
      unreadyUnitIds(tx, courseIds),
    ]);

    const courseById = new Map(courses.map((course) => [course.id, course]));
    const enrollmentById = new Map(full.map((row) => [row.id, row]));

    const unitsByCourse = new Map<string, { id: string; title: string }[]>();
    for (const unit of units) {
      if (unready.has(unit.id)) continue;
      const list = unitsByCourse.get(unit.section.courseId) ?? [];
      list.push({ id: unit.id, title: unit.title });
      unitsByCourse.set(unit.section.courseId, list);
    }

    const doneByEnrollment = new Map<string, Set<string>>();
    for (const row of completed) {
      const set = doneByEnrollment.get(row.enrollmentId) ?? new Set<string>();
      set.add(row.unitId);
      doneByEnrollment.set(row.enrollmentId, set);
    }

    // Built in the order given, so a caller that sorted by due date keeps it.
    return enrollments.flatMap((row) => {
      const enrollment = enrollmentById.get(row.id);
      const course = courseById.get(row.courseId);
      if (!enrollment || !course) return [];

      const done = doneByEnrollment.get(row.id) ?? new Set<string>();
      const nextUnit =
        unitsByCourse.get(row.courseId)?.find((unit) => !done.has(unit.id)) ?? null;

      return [toEnrolledCourse({ enrollment, course, nextUnit })];
    });
  }

  /**
   * Turns "these courses, these paths, these people, these groups" into a
   * flat pair of lists.
   *
   * De-duplicated on both sides, because a person can be in two of the chosen
   * groups and a course can be in two of the chosen paths — and the wizard's
   * count has to be the number of enrolments that will exist, not the number
   * of selections that were made.
   */
  private async expand(
    input: EnrolRequest,
    db: Prisma.TransactionClient,
  ): Promise<{ courseIds: string[]; learnerIds: string[] }> {
    /*
     * An instructor enrols people on the courses they teach and the paths
     * they made — and is told so, rather than having the rest quietly
     * dropped, which would enrol fewer people than the screen said.
     * DECISIONS 216.
     */
    const teacher = this.context.teacherId();
    if (teacher !== null) {
      const [taught, owned] = await Promise.all([
        db.course.count({
          where: { id: { in: input.courseIds }, ...taughtBy(teacher) },
        }),
        db.learningPath.count({
          where: { id: { in: input.pathIds }, createdById: teacher },
        }),
      ]);
      if (
        taught !== new Set(input.courseIds).size ||
        owned !== new Set(input.pathIds).size
      ) {
        throw forbidden();
      }
    }

    /*
     * People named one by one have to be this organisation's: their ids go
     * straight into enrolment rows. Groups, paths and courses are only read
     * from, so another organisation's is simply not found and adds nobody.
     * F-23.
     */
    await assertOwn(db, "person", "userIds", input.userIds);

    const [pathCourses, groupMembers] = await Promise.all([
      input.pathIds.length > 0
        ? db.pathCourse.findMany({
            where: { pathId: { in: input.pathIds } },
            select: { courseId: true },
          })
        : [],
      input.groupIds.length > 0
        ? db.groupMember.findMany({
            where: { groupId: { in: input.groupIds } },
            select: { userId: true },
          })
        : [],
    ]);

    const chosen = [
      ...new Set([...input.courseIds, ...pathCourses.map((row) => row.courseId)]),
    ];

    /*
     * Published courses only. A draft is not ready for anybody to take, and
     * enrolling on one put it on people's home page and sent them a "you have
     * been assigned" email for something they could not yet see. A path with
     * a draft in it enrols on the rest. See docs/DECISIONS.md 204.
     */
    const published =
      chosen.length === 0
        ? []
        : await db.course.findMany({
            where: { id: { in: chosen }, status: "PUBLISHED" },
            select: { id: true },
          });
    const courseIds = published.map((course) => course.id);

    const learnerIds = [
      ...new Set([...input.userIds, ...groupMembers.map((row) => row.userId)]),
    ];

    return { courseIds, learnerIds };
  }
}

/** "Due N days after enrolment", resolved to a date at the moment of enrolling. */
function dueDateFor(dueInDays: number | null): Date | null {
  return dueInDays === null ? null : new Date(Date.now() + dueInDays * DAY_MS);
}

/** "was enrolled on …" for each enrolment just made, for the dashboards' feed. */
function enrolledEvents(
  tenantId: string,
  created: readonly { userId: string; courseId: string }[],
  courses: readonly { id: string; title: string }[],
): Parameters<typeof logActivities>[1] {
  const titles = new Map(courses.map((course) => [course.id, course.title]));
  return created.map((enrollment) => ({
    tenantId,
    actorId: enrollment.userId,
    action: "ENROLLED" as const,
    targetType: "COURSE" as const,
    targetId: enrollment.courseId,
    summary: `was enrolled on ${titles.get(enrollment.courseId) ?? "a course"}`,
  }));
}
