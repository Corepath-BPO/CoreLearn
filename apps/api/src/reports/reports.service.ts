import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  ActivityEventSchema,
  AdminDashboardSchema,
  CourseCompletionRowSchema,
  LearnerProgressRowSchema,
  courseCompletionTable,
  learnerProgressTable,
  reportCsv,
  reportFileName,
  type AdminDashboard,
  type CourseCompletionRow,
  type DashboardAction,
  type ExportableReport,
  type LearnerProgressRow,
  type ReportRange,
  type SetupTask,
} from "@corelearn/contracts";

import { coursesFor, taughtBy } from "../auth/teaching.js";
import {
  expiringCertificate,
  renewedCertificateIds,
} from "../certificates/live-certificate.js";
import { USER_SUMMARY_SELECT, iso, isoOrNull, toUserSummary } from "../common/mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  PENDING_ATTEMPT_SELECT,
  pendingAnswers,
  pendingAttemptsFor,
} from "../quizzes/pending-answers.js";
import { assertFeature } from "../tenancy/limits.js";
import { RequestContext } from "../tenancy/request-context.js";

const DAY_MS = 86_400_000;

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
  ) {}

  /**
   * The admin dashboard, in one response.
   *
   * Every card carries its own count, label and link, because the contract
   * says so and the reason is good: a screen cannot render "12 overdue" with
   * no way to act on it if the number and the action arrive together.
   */
  async dashboard(): Promise<AdminDashboard> {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);

    const tenant = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: this.context.tenantId() },
      select: {
        certificateExpiryRemindersDays: true,
        logoUrl: true,
        brandColor: true,
      },
    });

    /*
     * An instructor's dashboard is their courses: the people on them, the
     * marking they bring and the drafts among them. The cards about the
     * organisation — invitations, certificates, the setup checklist — are
     * not theirs to act on, so they are not shown. DECISIONS 216.
     */
    const teacher = this.context.teacherId();
    const taught = coursesFor(teacher);
    const onTaught = teacher === null ? {} : { course: taughtBy(teacher) };
    /*
     * Anybody on a course is a learner here, whatever their role: an
     * administrator taking a course is learning, and leaving them out made
     * "People 0 of 0" sit beside "1 of 1 finished". DECISIONS 242.
     */
    const learnersHere = (extra: Prisma.UserWhereInput): Prisma.UserWhereInput => ({
      ...extra,
      status: { not: "DEACTIVATED" },
      enrollments: { some: onTaught },
    });

    const core = await this.prisma.transaction(async (tx) => {
      const taughtIds =
        teacher === null
          ? null
          : (await tx.course.findMany({ where: taught, select: { id: true } })).map(
              (course) => course.id,
            );
      const reminderDays = tenant.certificateExpiryRemindersDays;
      const renewed = await renewedCertificateIds(tx, now, reminderDays);

      const [
        overdue,
        toGrade,
        answersToMark,
        drafts,
        expiring,
        pendingInvites,
        totalLearners,
        activeLearners,
        publishedCourses,
        groupsWithEnrolments,
        activity,
        otherPeople,
      ] = await Promise.all([
        tx.enrollment.count({ where: { status: "OVERDUE", ...onTaught } }),
        tx.submission.count({
          where: { status: "SUBMITTED", assignment: { unit: { section: onTaught } } },
        }),
        /*
         * Answers, not attempts — the queue this card links to lists answers,
         * and a quiz with two written questions is two of them. Counted by the
         * function that builds the queue, so the number on the card is the
         * number of rows the marker finds.
         */
        tx.quizAttempt
          .findMany({
            where: pendingAttemptsFor(teacher),
            select: PENDING_ATTEMPT_SELECT,
          })
          .then((attempts) => pendingAnswers(attempts).length),
        tx.course.count({ where: { status: "DRAFT", ...taught } }),
        tx.certificate.count({
          where: {
            ...onTaught,
            ...expiringCertificate(now, reminderDays),
            id: { notIn: renewed },
          },
        }),
        tx.user.count({ where: { status: "INVITED" } }),
        tx.user.count({ where: learnersHere({}) }),
        tx.user.count({
          where: learnersHere({ lastActiveAt: { gte: thirtyDaysAgo } }),
        }),
        tx.course.count({ where: { status: "PUBLISHED", ...taught } }),
        /*
         * "Enrol a group on something" is done either way it can be done:
         * through the wizard, which writes enrolments with source GROUP, or
         * by giving a group an auto-enrol rule. Counting only the rules
         * leaves an organisation that has enrolled everybody through the
         * wizard still being told to try it.
         */
        Promise.all([
          tx.enrollment.count({ where: { source: "GROUP" } }),
          tx.groupAutoEnrollCourse.count(),
          tx.groupAutoEnrollPath.count(),
        ]).then((counts) => counts.reduce((sum, count) => sum + count, 0)),
        tx.activityEvent.findMany({
          // An instructor's feed is what happened on their courses.
          where:
            taughtIds === null
              ? {}
              : { targetType: "COURSE", targetId: { in: taughtIds } },
          orderBy: { createdAt: "desc" },
          take: 12,
          select: {
            id: true,
            tenantId: true,
            action: true,
            targetType: true,
            targetId: true,
            summary: true,
            createdAt: true,
            actor: { select: USER_SUMMARY_SELECT },
          },
        }),
        // "Invite your first people" is done once anybody but you is here —
        // not once somebody is enrolled, which the administrator can be.
        tx.user.count({ where: { id: { not: this.context.requireSession().userId } } }),
      ]);

      const topCourses = await tx.course.findMany({
        where: { status: "PUBLISHED", ...taught },
        select: {
          id: true,
          title: true,
          _count: { select: { enrollments: true } },
          enrollments: { where: { status: "COMPLETED" }, select: { id: true } },
        },
        orderBy: { enrollments: { _count: "desc" } },
        take: 5,
      });

      const anyCourse = publishedCourses > 0 || drafts > 0;

      return {
        overdue,
        toGrade: toGrade + answersToMark,
        drafts,
        expiring,
        pendingInvites,
        totalLearners,
        activeLearners,
        publishedCourses,
        groupsWithEnrolments,
        anyCourse,
        activity,
        topCourses,
        otherPeople,
      };
    });

    const completions = await this.completionsByDay(thirtyDaysAgo, teacher);

    // Each card opens the area it was asked from.
    const area = teacher === null ? "/admin" : "/teach";

    const teaching: DashboardAction[] = [
      {
        kind: "OVERDUE_LEARNERS",
        count: core.overdue,
        label: core.overdue === 1 ? "enrolment overdue" : "enrolments overdue",
        actionLabel: "See who",
        href: `${area}/enrollments?status=OVERDUE`,
        tone: core.overdue > 0 ? "urgent" : "neutral",
      },
      {
        kind: "SUBMISSIONS_TO_GRADE",
        count: core.toGrade,
        label: core.toGrade === 1 ? "piece of work to mark" : "pieces of work to mark",
        actionLabel: "Start marking",
        href: `${area}/grading`,
        tone: core.toGrade > 0 ? "attention" : "neutral",
      },
      {
        kind: "DRAFT_COURSES",
        count: core.drafts,
        label: core.drafts === 1 ? "course still a draft" : "courses still drafts",
        actionLabel: "Open the builder",
        href: `${area}/courses?status=DRAFT`,
        tone: "neutral",
      },
    ];

    const actions: DashboardAction[] = [
      ...teaching,
      {
        kind: "EXPIRING_CERTIFICATES",
        count: core.expiring,
        label:
          core.expiring === 1
            ? "certificate expiring soon"
            : "certificates expiring soon",
        actionLabel: "Review them",
        href: "/admin/certificates?state=expiring",
        tone: core.expiring > 0 ? "attention" : "neutral",
      },
      {
        kind: "PENDING_INVITES",
        count: core.pendingInvites,
        label:
          core.pendingInvites === 1 ? "invitation unanswered" : "invitations unanswered",
        actionLabel: "See who",
        href: "/admin/users?status=INVITED",
        tone: "neutral",
      },
    ];

    return AdminDashboardSchema.parse({
      actions: teacher === null ? actions : teaching,
      activeLearners30Days: core.activeLearners,
      totalLearners: core.totalLearners,
      completions30Days: completions,
      topCourses: core.topCourses.map((course) => ({
        courseId: course.id,
        title: course.title,
        enrolled: course._count.enrollments,
        completed: course.enrollments.length,
        completionRate: percent(course.enrollments.length, course._count.enrollments),
      })),
      recentActivity: core.activity.map((event) =>
        ActivityEventSchema.parse({
          id: event.id,
          tenantId: event.tenantId,
          actor: toUserSummary(event.actor),
          action: event.action,
          targetType: event.targetType,
          targetId: event.targetId,
          summary: event.summary,
          createdAt: iso(event.createdAt),
        }),
      ),
      setupChecklist: teacher === null ? this.setupChecklist(core, tenant) : null,
    });
  }

  /**
   * The first-run checklist, so a new administrator never faces an empty
   * screen — and null once they are past it, so an established organisation
   * is not nagged about things it did a year ago.
   */
  private setupChecklist(
    core: {
      otherPeople: number;
      anyCourse: boolean;
      publishedCourses: number;
      groupsWithEnrolments: number;
    },
    tenant: { logoUrl: string | null; brandColor: string },
  ): SetupTask[] | null {
    const tasks: SetupTask[] = [
      {
        id: "INVITE_PEOPLE",
        label: "Invite your first people",
        href: "/admin/users",
        done: core.otherPeople > 0,
      },
      {
        id: "CREATE_COURSE",
        label: "Build a course",
        href: "/admin/courses",
        done: core.anyCourse,
      },
      {
        id: "PUBLISH_COURSE",
        label: "Publish it",
        href: "/admin/courses",
        done: core.publishedCourses > 0,
      },
      {
        id: "ENROL_GROUP",
        label: "Enrol a group on something",
        href: "/admin/enrollments",
        done: core.groupsWithEnrolments > 0,
      },
      {
        id: "BRANDING",
        label: "Add your logo and brand colour",
        href: "/admin/settings",
        // The default green means nobody has chosen one yet.
        done: tenant.logoUrl !== null || tenant.brandColor.toLowerCase() !== "#7bc043",
      },
    ];

    return tasks.every((task) => task.done) ? null : tasks;
  }

  /**
   * Completions per day for the chart.
   *
   * Raw SQL because it is a group-by-day with a gap-filled series, which is
   * a database job — and inside a transaction, because the tenant-scoped
   * client does not intercept raw queries.
   */
  private async completionsByDay(
    since: Date,
    teacher: string | null,
  ): Promise<{ date: string; completions: number }[]> {
    const rows = await this.prisma.transaction(
      async (tx) =>
        tx.$queryRaw<{ day: Date; completions: bigint }[]>`
        SELECT date_trunc('day', completed_at) AS day, count(*) AS completions
        FROM enrollments
        WHERE completed_at IS NOT NULL AND completed_at >= ${since}
          AND (${teacher}::text IS NULL OR course_id IN (
            SELECT course_id FROM course_instructors WHERE user_id = ${teacher}
          ))
        GROUP BY 1
        ORDER BY 1
      `,
    );

    const byDay = new Map(
      rows.map((row) => [startOfDay(row.day).getTime(), Number(row.completions)]),
    );

    /*
     * Every day in the window, including the empty ones. A chart drawn from
     * only the days that had completions has no gaps in it — it just shows a
     * line that slopes wrongly, which is worse than a flat stretch.
     */
    const series: { date: string; completions: number }[] = [];
    const start = startOfDay(since);

    for (let day = 0; day <= 30; day += 1) {
      const date = new Date(start.getTime() + day * DAY_MS);
      series.push({
        date: date.toISOString(),
        completions: byDay.get(date.getTime()) ?? 0,
      });
    }

    return series;
  }

  /** One row per course: how many are on it, and how they are getting on. */
  async courseCompletion(range: ReportRange): Promise<CourseCompletionRow[]> {
    const since = rangeStart(range);

    const courses = await this.prisma.scoped.course.findMany({
      where: { status: { not: "DRAFT" }, ...coursesFor(this.context.teacherId()) },
      select: {
        id: true,
        title: true,
        category: true,
        estimatedMinutes: true,
        enrollments: {
          where: { enrolledAt: { gte: since } },
          select: { status: true, enrolledAt: true, completedAt: true },
        },
      },
      orderBy: { title: "asc" },
    });

    return courses.map((course) => {
      const enrolled = course.enrollments.length;
      const completed = course.enrollments.filter((e) => e.status === "COMPLETED").length;
      const inProgress = course.enrollments.filter(
        (e) => e.status === "IN_PROGRESS",
      ).length;
      const overdue = course.enrollments.filter((e) => e.status === "OVERDUE").length;

      // Real time taken is days, from enrolment to finishing. Time spent in
      // lessons is not measured, so it is not claimed. DECISIONS 243.
      const days = course.enrollments.flatMap((e) =>
        e.completedAt === null
          ? []
          : [Math.max(e.completedAt.getTime() - e.enrolledAt.getTime(), 0) / DAY_MS],
      );

      return CourseCompletionRowSchema.parse({
        courseId: course.id,
        title: course.title,
        category: course.category,
        enrolled,
        completed,
        inProgress,
        overdue,
        completionRate: percent(completed, enrolled),
        lengthMinutes: course.estimatedMinutes,
        medianDaysToFinish: days.length === 0 ? null : Math.round(median(days) * 10) / 10,
      });
    });
  }

  /** One row per learner, for the export the compliance officer wants. */
  async learnerProgress(range: ReportRange): Promise<LearnerProgressRow[]> {
    const since = rangeStart(range);
    // An instructor's learners are the people on their courses, counted on
    // those courses only. DECISIONS 216.
    const teacher = this.context.teacherId();
    const onTaught = teacher === null ? {} : { course: taughtBy(teacher) };

    const users = await this.prisma.scoped.user.findMany({
      where: {
        // Anyone on a course, whatever their role — as the dashboards count
        // them, and as "By course" already did. DECISIONS 242.
        status: { not: "DEACTIVATED" },
        enrollments: { some: onTaught },
      },
      select: {
        ...USER_SUMMARY_SELECT,
        lastActiveAt: true,
        groupMemberships: { select: { group: { select: { name: true } } } },
        enrollments: {
          where: { enrolledAt: { gte: since }, ...onTaught },
          select: {
            status: true,
            minutesRemaining: true,
            course: { select: { estimatedMinutes: true } },
          },
        },
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    });

    return users.map((user) =>
      LearnerProgressRowSchema.parse({
        user: toUserSummary(user),
        groupNames: user.groupMemberships.map((row) => row.group.name).sort(),
        assigned: user.enrollments.length,
        completed: user.enrollments.filter((e) => e.status === "COMPLETED").length,
        overdue: user.enrollments.filter((e) => e.status === "OVERDUE").length,
        minutesLearned: user.enrollments.reduce(
          (sum, e) => sum + Math.max(e.course.estimatedMinutes - e.minutesRemaining, 0),
          0,
        ),
        lastActiveAt: isoOrNull(user.lastActiveAt),
      }),
    );
  }
  /**
   * A report as a CSV file. The controller has already checked `report:export`;
   * this checks the organisation has the feature, before anything is read.
   * The rows are the ones the screen shows, the same person seeing the same
   * report: an instructor's is still their own courses. DECISIONS 316.
   */
  async exportCsv(
    report: ExportableReport,
    range: ReportRange,
  ): Promise<{ fileName: string; body: string }> {
    await assertFeature(this.prisma.scoped, this.context.tenantId(), "reportsExport");
    const table =
      report === "course-completion"
        ? courseCompletionTable(await this.courseCompletion(range))
        : learnerProgressTable(await this.learnerProgress(range));
    return { fileName: reportFileName(report, range), body: reportCsv(table) };
  }
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function rangeStart(range: ReportRange): Date {
  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : 365;
  return new Date(Date.now() - days * DAY_MS);
}
