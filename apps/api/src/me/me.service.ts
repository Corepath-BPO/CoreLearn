import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  LearnerHomeSchema,
  toDoList,
  type EnrolledCourse,
  type LearnerHome,
  type MyLearningParams,
  type Paginated,
  type User,
  type UserPreferences,
} from "@corelearn/contracts";

import { liveCertificate } from "../certificates/live-certificate.js";
import { USER_SELECT, toUser } from "../common/mappers.js";
import { decodeCursor, paginate } from "../common/pagination.js";
import { COURSE_SUMMARY_SELECT, toCourseSummary } from "../courses/course.mappers.js";
import { EnrollmentsService } from "../enrollments/enrollments.service.js";
import { ActivityService } from "../gamification/activity.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";

const DAY_MS = 86_400_000;

@Injectable()
export class MeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly enrollments: EnrollmentsService,
    private readonly activity: ActivityService,
  ) {}

  /**
   * "What should I do next", answered in one response.
   *
   * It has to be one response: the page is a single decision, and a version
   * that assembled itself from six requests would show the learner an empty
   * card, then a card, then a different card.
   */
  async home(): Promise<LearnerHome> {
    const session = this.context.requireSession();

    const tenant = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: session.tenantId },
      select: { weeklyGoalMinutes: true, certificateExpiryRemindersDays: true },
    });

    const [core, weeklyGoal, streak] = await Promise.all([
      this.prisma.transaction((tx) =>
        this.homeCore(tx, session.userId, tenant.certificateExpiryRemindersDays),
      ),
      this.activity.weeklyGoal(session.userId, tenant.weeklyGoalMinutes),
      this.activity.streak(session.userId, tenant.weeklyGoalMinutes),
    ]);

    return LearnerHomeSchema.parse({ ...core, weeklyGoal, streak });
  }

  private async homeCore(
    tx: Prisma.TransactionClient,
    userId: string,
    expiryReminderDays: number,
  ) {
    const now = new Date();
    const rows = await tx.enrollment.findMany({
      // A draft is not shown to learners, even somebody enrolled on one before
      // that was refused. DECISIONS 204.
      where: { userId, course: { status: { not: "DRAFT" } } },
      select: { id: true, courseId: true, status: true, dueAt: true },
    });

    const active = rows.filter((row) => row.status !== "COMPLETED");
    const renewals = await this.renewals(tx, userId, now, expiryReminderDays);
    // Finished, but its certificate is about to run out.
    const renewing = rows.filter(
      (row) => row.status === "COMPLETED" && renewals.has(row.courseId),
    );

    const [listed, lastOpened] = await Promise.all([
      this.enrollments.hydrate(tx, [...active, ...renewing]),
      this.lastOpened(
        tx,
        active.map((row) => row.id),
      ),
    ]);
    const hydrated = listed.filter((row) => row.enrollment.status !== "COMPLETED");

    const todo = toDoList(
      listed.map((item) => ({
        item,
        renewBy: renewals.get(item.course.id)?.toISOString() ?? null,
        lastOpenedAt: lastOpened.get(item.enrollment.id)?.toISOString() ?? null,
      })),
      now,
    );

    const inProgress = hydrated.filter((row) => row.enrollment.status === "IN_PROGRESS");

    /*
     * Overdue first, then soonest. Sorted on the date rather than the status,
     * because "overdue" and "due on Friday" are the same question asked of the
     * same field and one comparison keeps them consistent.
     */
    const dueSoon = hydrated
      .filter((row) => row.enrollment.dueAt !== null)
      .sort((a, b) => (a.enrollment.dueAt ?? "").localeCompare(b.enrollment.dueAt ?? ""));

    /*
     * The Continue card: the thing closest to being finished, because
     * finishing something is more motivating than starting something. Falls
     * back to anything active at all, so a learner with three untouched
     * courses still gets a card rather than the welcome state.
     */
    const firstActive = active[0];

    const continueLearning =
      [...inProgress].sort(
        (a, b) => a.enrollment.minutesRemaining - b.enrollment.minutesRemaining,
      )[0] ??
      hydrated.find((row) => row.enrollment.id === firstActive?.id) ??
      null;

    const recommended = await tx.course.findMany({
      where: {
        status: "PUBLISHED",
        visibility: "CATALOG",
        enrollments: { none: { userId } },
      },
      select: COURSE_SUMMARY_SELECT,
      orderBy: { title: "asc" },
      take: 4,
    });

    return {
      todo,
      continueLearning,
      dueSoon: dueSoon.slice(0, 4),
      inProgress: inProgress.slice(0, 6),
      recommended: recommended.map(toCourseSummary),
      // Drives the welcome state instead of the normal layout. Enrolled on
      // nothing at all, not "nothing in progress" — somebody with four
      // untouched courses is not new, they are behind.
      isNewLearner: rows.length === 0,
    };
  }

  /**
   * When each course's certificate runs out, for the ones inside the
   * organisation's reminder window: the certificates the reminder email is
   * about (`RemindersService`). Only the newest for each course, because one
   * already renewed needs nothing more (DECISIONS 325).
   */
  private async renewals(
    tx: Prisma.TransactionClient,
    userId: string,
    now: Date,
    expiryReminderDays: number,
  ): Promise<Map<string, Date>> {
    const certificates = await tx.certificate.findMany({
      where: {
        userId,
        courseId: { not: null },
        ...liveCertificate(now),
      },
      select: { courseId: true, expiresAt: true },
      // So the newest for a course is the one the map keeps.
      orderBy: { issuedAt: "asc" },
    });
    const newest = new Map(certificates.map((row) => [row.courseId, row.expiresAt]));

    const windowEnd = now.getTime() + expiryReminderDays * DAY_MS;
    return new Map(
      [...newest].flatMap(([courseId, expiresAt]) =>
        courseId && expiresAt && expiresAt.getTime() <= windowEnd
          ? [[courseId, expiresAt] as const]
          : [],
      ),
    );
  }

  /**
   * When the learner was last in each course. The last write to its progress,
   * because every lesson opened makes one; `openedAt` is only the first time.
   */
  private async lastOpened(
    tx: Prisma.TransactionClient,
    enrollmentIds: string[],
  ): Promise<Map<string, Date>> {
    if (enrollmentIds.length === 0) return new Map();

    const rows = await tx.unitProgress.groupBy({
      by: ["enrollmentId"],
      where: { enrollmentId: { in: enrollmentIds } },
      _max: { updatedAt: true },
    });

    return new Map(
      rows.flatMap((row) =>
        row._max.updatedAt ? [[row.enrollmentId, row._max.updatedAt] as const] : [],
      ),
    );
  }

  /** My Learning: every enrolment, filtered and sorted as the screen asks. */
  async learning(params: MyLearningParams = {}): Promise<Paginated<EnrolledCourse>> {
    const session = this.context.requireSession();
    const page = decodeCursor(params.cursor, params.limit);

    const where: Prisma.EnrollmentWhereInput = {
      userId: session.userId,
      ...(params.status ? { status: params.status } : {}),
      course: {
        status: { not: "DRAFT" },
        ...(params.category ? { category: params.category } : {}),
      },
      ...dueFilter(params.due),
    };

    return this.prisma.transaction(async (tx) => {
      const [rows, total] = await Promise.all([
        tx.enrollment.findMany({
          where,
          select: { id: true, courseId: true },
          orderBy: sortFor(params.sort),
          skip: page.skip,
          take: page.take,
        }),
        tx.enrollment.count({ where }),
      ]);

      const hydrated = await this.enrollments.hydrate(tx, rows);
      return paginate(hydrated, total, page);
    });
  }

  /**
   * Saves the preferences that belong to the person rather than the browser —
   * reduce motion, theme, whether they appear on a leaderboard.
   */
  async updatePreferences(preferences: UserPreferences): Promise<User> {
    const session = this.context.requireSession();

    const updated = await this.prisma.scoped.user.update({
      where: { id: session.userId },
      data: {
        reduceMotion: preferences.reduceMotion,
        theme: preferences.theme,
        leaderboardOptIn: preferences.leaderboardOptIn,
        notifyCourseAssigned: preferences.notifications.courseAssigned,
        notifyDueSoon: preferences.notifications.dueSoon,
        notifyOverdue: preferences.notifications.overdue,
        notifySubmissionGraded: preferences.notifications.submissionGraded,
        notifyCertificateEarned: preferences.notifications.certificateEarned,
        notifyWeeklySummary: preferences.notifications.weeklySummary,
      },
      select: USER_SELECT,
    });

    return toUser(updated);
  }
}

/** "Due this week" and friends, rather than a raw date range. */
function dueFilter(due: MyLearningParams["due"]): Prisma.EnrollmentWhereInput {
  const now = new Date();

  switch (due) {
    case "overdue":
      return { dueAt: { lt: now }, status: { not: "COMPLETED" } };
    case "this-week":
      return { dueAt: { gte: now, lte: new Date(now.getTime() + 7 * DAY_MS) } };
    case "this-month":
      return { dueAt: { gte: now, lte: new Date(now.getTime() + 30 * DAY_MS) } };
    case "none":
      return { dueAt: null };
    default:
      return {};
  }
}

function sortFor(
  sort: MyLearningParams["sort"],
): Prisma.EnrollmentOrderByWithRelationInput[] {
  switch (sort) {
    case "title":
      return [{ course: { title: "asc" } }];
    case "shortest":
      // For somebody with twenty minutes who wants to finish something.
      return [{ minutesRemaining: "asc" }, { id: "asc" }];
    case "due":
      /*
       * Soonest first, with the undated ones last rather than first. Postgres
       * sorts nulls last on an ascending sort by default, which is what is
       * wanted here — a course with no deadline is not the most urgent thing
       * a learner has.
       */
      return [{ dueAt: "asc" }, { id: "asc" }];
    case "recent":
    default:
      return [{ enrolledAt: "desc" }, { id: "asc" }];
  }
}
