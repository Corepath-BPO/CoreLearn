import { createHash, randomBytes } from "node:crypto";
import { type EmailKind, type Prisma } from "@corelearn/database";

import { renewalOf } from "../certificates/live-certificate.js";
import * as messages from "../mail/messages.js";
import { type Message } from "../mail/render.js";

/**
 * What an email is about, read fresh, and what it should say.
 *
 * Called twice in a notification's life: when the event happens, for the
 * in-app copy, and again by the job that sends the email — so the email says
 * what is true when it is sent rather than what was true when it was queued.
 * A reminder about a course somebody has since finished is not sent; it is
 * skipped, and the reason recorded.
 */

export type MessageContext = {
  productName: string;
  organisationName: string;
  appUrl: string;
  date: (date: Date) => string;
  now: Date;
  /** The tenant's weekly goal, for the summary. */
  weeklyGoalMinutes: number;
};

export type Built = { message: Message } | { skip: string };

/**
 * Build the message for one delivery.
 *
 * INVITATION and PASSWORD_RESET write as well as read: their link carries a
 * token, and the token is minted here, at send time, with only its hash
 * stored. That is what keeps a credential out of the queue — the job payload
 * is a delivery id — and it means a retry sends a fresh link rather than one
 * that may already be in a log somewhere (DECISIONS 182). Never call this for
 * those two kinds outside the sending job.
 */
export async function buildMessage(
  tx: Prisma.TransactionClient,
  kind: EmailKind,
  subjectId: string | null,
  recipientId: string,
  ctx: MessageContext,
): Promise<Built> {
  if (subjectId === null)
    return { skip: "Nothing to say: the delivery names no subject." };

  switch (kind) {
    case "INVITATION": {
      const invite = await tx.invite.findUnique({
        where: { id: subjectId },
        select: {
          acceptedAt: true,
          expiresAt: true,
          invitedBy: { select: { firstName: true, lastName: true } },
        },
      });
      if (!invite) return { skip: "The invitation no longer exists." };
      if (invite.acceptedAt)
        return { skip: "The invitation was accepted before it was sent." };
      if (invite.expiresAt <= ctx.now)
        return { skip: "The invitation expired before it was sent." };

      const token = mint();
      await tx.invite.update({
        where: { id: subjectId },
        data: { tokenHash: sha256(token) },
      });

      return {
        message: messages.invitation({
          productName: ctx.productName,
          organisationName: ctx.organisationName,
          inviterName:
            `${invite.invitedBy.firstName} ${invite.invitedBy.lastName}`.trim() || null,
          link: `${ctx.appUrl}/invite/${token}`,
          expiresAt: invite.expiresAt,
          date: ctx.date,
        }),
      };
    }

    case "PASSWORD_RESET": {
      const reset = await tx.passwordResetToken.findUnique({
        where: { id: subjectId },
        select: { usedAt: true, expiresAt: true },
      });
      if (!reset) return { skip: "The reset request no longer exists." };
      if (reset.usedAt) return { skip: "The reset link was used before it was sent." };
      if (reset.expiresAt <= ctx.now)
        return { skip: "The reset request expired before it was sent." };

      const token = mint();
      await tx.passwordResetToken.update({
        where: { id: subjectId },
        data: { tokenHash: sha256(token) },
      });

      return {
        message: messages.passwordReset({
          productName: ctx.productName,
          link: `${ctx.appUrl}/reset-password?token=${encodeURIComponent(token)}`,
        }),
      };
    }

    case "COURSE_ASSIGNED": {
      const enrollment = await tx.enrollment.findUnique({
        where: { id: subjectId },
        select: { dueAt: true, course: { select: { title: true, slug: true } } },
      });
      if (!enrollment) return { skip: "The enrolment was removed." };
      return {
        message: messages.courseAssigned({
          courseTitle: enrollment.course.title,
          courseSlug: enrollment.course.slug,
          dueAt: enrollment.dueAt,
          date: ctx.date,
        }),
      };
    }

    case "SUBMISSION_GRADED":
      return workMarked(tx, subjectId);

    case "CERTIFICATE_EARNED": {
      const certificate = await tx.certificate.findUnique({
        where: { id: subjectId },
        select: { title: true, revokedAt: true },
      });
      if (!certificate) return { skip: "The certificate no longer exists." };
      if (certificate.revokedAt) return { skip: "The certificate was withdrawn." };
      return {
        message: messages.certificateEarned({
          courseTitle: certificate.title,
          certificateId: subjectId,
        }),
      };
    }

    case "DUE_SOON":
    case "OVERDUE": {
      const enrollment = await tx.enrollment.findUnique({
        where: { id: subjectId },
        select: {
          status: true,
          dueAt: true,
          minutesRemaining: true,
          course: { select: { title: true, slug: true } },
        },
      });
      if (!enrollment) return { skip: "The enrolment was removed." };
      if (enrollment.status === "COMPLETED")
        return { skip: "The course was finished first." };
      if (!enrollment.dueAt) return { skip: "The course no longer has a due date." };

      const input = {
        courseTitle: enrollment.course.title,
        courseSlug: enrollment.course.slug,
        dueAt: enrollment.dueAt,
        minutesLeft: enrollment.minutesRemaining,
        date: ctx.date,
      };
      return {
        message: kind === "OVERDUE" ? messages.overdue(input) : messages.dueSoon(input),
      };
    }

    case "CERTIFICATE_EXPIRING": {
      const certificate = await tx.certificate.findUnique({
        where: { id: subjectId },
        select: {
          title: true,
          userId: true,
          courseId: true,
          pathId: true,
          issuedAt: true,
          expiresAt: true,
          revokedAt: true,
        },
      });
      if (!certificate) return { skip: "The certificate no longer exists." };
      if (certificate.revokedAt) return { skip: "The certificate was withdrawn." };
      if (!certificate.expiresAt) return { skip: "The certificate no longer expires." };
      if ((await tx.certificate.count({ where: renewalOf(certificate) })) > 0)
        return { skip: "The certificate has been renewed." };
      return {
        message: messages.certificateExpiring({
          title: certificate.title,
          certificateId: subjectId,
          expiresAt: certificate.expiresAt,
          date: ctx.date,
        }),
      };
    }

    case "WEEKLY_SUMMARY":
      return weeklySummary(tx, recipientId, ctx);
  }
}

/**
 * Marked work: an assignment submission or a quiz attempt's written answers.
 *
 * The subject id says which — `submission:<id>` or `attempt:<id>` — because
 * both kinds of work are marked in the same queue and the learner should hear
 * about both the same way.
 */
async function workMarked(
  tx: Prisma.TransactionClient,
  subjectId: string,
): Promise<Built> {
  const [type, id] = subjectId.split(":", 2);
  if (!id) return { skip: "The marked work could not be identified." };

  const course = { select: { title: true, slug: true } };

  if (type === "submission") {
    const submission = await tx.submission.findUnique({
      where: { id },
      select: {
        status: true,
        assignment: {
          select: { title: true, unit: { select: { section: { select: { course } } } } },
        },
      },
    });
    if (!submission) return { skip: "The submission no longer exists." };
    if (submission.status === "SUBMITTED")
      return { skip: "The submission is waiting to be marked again." };

    return {
      message: messages.workMarked({
        title: submission.assignment.title,
        courseTitle: submission.assignment.unit.section.course.title,
        courseSlug: submission.assignment.unit.section.course.slug,
        outcome: submission.status === "NEEDS_REVISION" ? "NEEDS_REVISION" : "GRADED",
      }),
    };
  }

  if (type === "attempt") {
    const attempt = await tx.quizAttempt.findUnique({
      where: { id },
      select: {
        awaitingMarking: true,
        quiz: {
          select: { title: true, unit: { select: { section: { select: { course } } } } },
        },
      },
    });
    if (!attempt) return { skip: "The quiz attempt no longer exists." };
    if (attempt.awaitingMarking)
      return { skip: "Some written answers are still waiting." };

    return {
      message: messages.workMarked({
        title: attempt.quiz.title,
        courseTitle: attempt.quiz.unit.section.course.title,
        courseSlug: attempt.quiz.unit.section.course.slug,
        outcome: "MARKED",
      }),
    };
  }

  return { skip: "The marked work could not be identified." };
}

/**
 * Last week, for one person: minutes against the goal, what is in progress,
 * what is due in the coming week.
 *
 * Skipped for somebody with nothing to report — no learning last week, and
 * nothing in progress or coming due — because "you did nothing and have
 * nothing to do" is not an email anybody needs every Monday.
 */
async function weeklySummary(
  tx: Prisma.TransactionClient,
  userId: string,
  ctx: MessageContext,
): Promise<Built> {
  const weekStart = startOfIsoWeek(ctx.now);
  const lastWeekStart = new Date(weekStart.getTime() - 7 * 86_400_000);

  // Raw, like the activity service: a sum grouped by nothing, over unit
  // completions in a window. Inside this transaction the tenant is set.
  const [row] = await tx.$queryRaw<{ minutes: number }[]>`
    SELECT COALESCE(SUM(u.estimated_minutes), 0)::int AS minutes
    FROM unit_progress up
    JOIN units u       ON u.id = up.unit_id
    JOIN enrollments e ON e.id = up.enrollment_id
    WHERE e.user_id = ${userId}
      AND up.status = 'COMPLETED'
      AND up.completed_at >= ${lastWeekStart}
      AND up.completed_at < ${weekStart}
  `;
  const minutesThisWeek = row?.minutes ?? 0;

  const open = await tx.enrollment.findMany({
    where: { userId, status: { in: ["NOT_STARTED", "IN_PROGRESS", "OVERDUE"] } },
    select: {
      status: true,
      progressPercent: true,
      dueAt: true,
      course: { select: { title: true } },
    },
    orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }],
  });

  const nextWeek = new Date(ctx.now.getTime() + 7 * 86_400_000);
  const inProgress = open
    .filter((enrollment) => enrollment.status !== "NOT_STARTED")
    .map((enrollment) => ({
      title: enrollment.course.title,
      percent: enrollment.progressPercent,
    }));
  const dueSoon = open.flatMap(({ dueAt, course }) =>
    dueAt && dueAt >= ctx.now && dueAt <= nextWeek
      ? [{ title: course.title, dueAt }]
      : [],
  );

  if (minutesThisWeek === 0 && inProgress.length === 0 && dueSoon.length === 0) {
    return { skip: "Nothing to summarise this week." };
  }

  return {
    message: messages.weeklySummary({
      minutesThisWeek,
      goalMinutes: ctx.weeklyGoalMinutes,
      inProgress,
      dueSoon,
      date: ctx.date,
    }),
  };
}

function startOfIsoWeek(date: Date): Date {
  const day = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const weekday = day.getUTCDay() === 0 ? 7 : day.getUTCDay();
  day.setUTCDate(day.getUTCDate() - (weekday - 1));
  return day;
}

function mint(): string {
  return randomBytes(32).toString("base64url");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
