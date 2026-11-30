import { randomInt } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";

import { featuresOf } from "../tenancy/limits.js";

import { PointsService } from "../gamification/points.service.js";
import { NotifyService } from "../notify/notify.service.js";
import { logActivity } from "../reports/activity-log.js";

/**
 * What finishing a course earns: its points and its certificate.
 *
 * Called by the rollup at the one moment it decides an enrolment is newly
 * finished, whichever write got it there — a page read to the end, a quiz
 * passed, an assignment handed in, a survey sent, an author deleting the one
 * lesson somebody had left. It used to live in the progress service and ran
 * only when that service's own write finished the course, so a course whose
 * last lesson was a quiz, an assignment or a survey was finished by those
 * services instead and never issued its certificate. DECISIONS 232.
 *
 * Inside the caller's transaction, like the rollup: the certificate and the
 * enrolment that says it was earned commit together, or neither does.
 */
@Injectable()
export class CourseFinish {
  constructor(
    private readonly points: PointsService,
    private readonly notify: NotifyService,
  ) {}

  async award(
    tx: Prisma.TransactionClient,
    input: { enrollmentId: string; now: Date },
  ): Promise<void> {
    const enrollment = await tx.enrollment.findUniqueOrThrow({
      where: { id: input.enrollmentId },
      select: {
        userId: true,
        tenantId: true,
        courseId: true,
        course: { select: { title: true, certificateTemplateId: true } },
      },
    });

    await this.points.award(tx, {
      userId: enrollment.userId,
      tenantId: enrollment.tenantId,
      reason: "COURSE_COMPLETED",
      description: `Finished ${enrollment.course.title}`,
    });

    await logActivity(tx, {
      tenantId: enrollment.tenantId,
      actorId: enrollment.userId,
      action: "COURSE_COMPLETED",
      targetType: "COURSE",
      targetId: enrollment.courseId,
      summary: `completed ${enrollment.course.title}`,
    });

    await this.issueCertificate(tx, {
      userId: enrollment.userId,
      tenantId: enrollment.tenantId,
      courseId: enrollment.courseId,
      courseTitle: enrollment.course.title,
      templateId: enrollment.course.certificateTemplateId,
      now: input.now,
    });

    // And any path this was the last course of. DECISIONS 245.
    const paths = await tx.learningPath.findMany({
      where: {
        certificateTemplateId: { not: null },
        courses: { some: { courseId: enrollment.courseId } },
      },
      select: { id: true },
    });
    for (const path of paths) {
      await this.awardPath(tx, {
        pathId: path.id,
        userIds: [enrollment.userId],
        now: input.now,
      });
    }
  }

  /**
   * A path's certificate, for whichever of these people have finished every
   * course on it and do not hold it yet. Without `userIds`, everybody who
   * has — which is what saving a path does, so that a path built from courses
   * people already finished gives them its certificate. DECISIONS 245.
   *
   * The path page said "Your certificate is ready" and nothing ever issued
   * one: path certificates did not exist anywhere in the API.
   */
  async awardPath(
    tx: Prisma.TransactionClient,
    input: { pathId: string; userIds?: readonly string[]; now: Date },
  ): Promise<void> {
    const path = await tx.learningPath.findUniqueOrThrow({
      where: { id: input.pathId },
      select: {
        id: true,
        tenantId: true,
        title: true,
        certificateTemplateId: true,
        courses: { select: { courseId: true } },
      },
    });
    if (path.certificateTemplateId === null || path.courses.length === 0) return;
    if (!(await featuresOf(tx, path.tenantId)).certificates) return;

    const courseIds = path.courses.map((row) => row.courseId);
    const finished = await tx.enrollment.groupBy({
      by: ["userId"],
      where: {
        courseId: { in: courseIds },
        status: "COMPLETED",
        ...(input.userIds === undefined ? {} : { userId: { in: [...input.userIds] } }),
      },
      _count: { courseId: true },
    });
    const qualified = finished
      .filter((row) => row._count.courseId === courseIds.length)
      .map((row) => row.userId);
    if (qualified.length === 0) return;

    const holding = new Set(
      (
        await tx.certificate.findMany({
          where: { pathId: path.id, userId: { in: qualified } },
          select: { userId: true },
        })
      ).map((row) => row.userId),
    );

    for (const userId of qualified) {
      if (holding.has(userId)) continue;
      await this.createCertificate(tx, {
        userId,
        tenantId: path.tenantId,
        courseId: null,
        pathId: path.id,
        title: path.title,
        templateId: path.certificateTemplateId,
        now: input.now,
      });
    }
  }

  private async issueCertificate(
    tx: Prisma.TransactionClient,
    input: {
      userId: string;
      tenantId: string;
      courseId: string;
      courseTitle: string;
      templateId: string | null;
      now: Date;
    },
  ): Promise<void> {
    if (input.templateId === null) return;
    // Switched off for the organisation: the course still completes, without one.
    if (!(await featuresOf(tx, input.tenantId)).certificates) return;

    // Finishing a course twice does not issue a second certificate.
    const existing = await tx.certificate.findFirst({
      where: { userId: input.userId, courseId: input.courseId },
      select: { id: true },
    });
    if (existing) return;

    await this.createCertificate(tx, {
      userId: input.userId,
      tenantId: input.tenantId,
      courseId: input.courseId,
      pathId: null,
      title: input.courseTitle,
      templateId: input.templateId,
      now: input.now,
    });
  }

  /** One certificate, for a course or a path, and the email that says so. */
  private async createCertificate(
    tx: Prisma.TransactionClient,
    input: {
      userId: string;
      tenantId: string;
      courseId: string | null;
      pathId: string | null;
      title: string;
      templateId: string;
      now: Date;
    },
  ): Promise<void> {
    const [template, user] = await Promise.all([
      tx.certificateTemplate.findUniqueOrThrow({
        where: { id: input.templateId },
        select: { id: true, expiresAfterDays: true },
      }),
      tx.user.findUniqueOrThrow({
        where: { id: input.userId },
        select: { firstName: true, lastName: true },
      }),
    ]);

    const certificate = await tx.certificate.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        courseId: input.courseId,
        pathId: input.pathId,
        templateId: template.id,
        title: input.title,
        /*
         * The name is copied rather than joined at read time. A certificate is
         * a document about a moment — if somebody changes their surname next
         * year, the one issued today still says what it said.
         */
        learnerName: `${user.firstName} ${user.lastName}`,
        verificationCode: await uniqueVerificationCode(tx),
        issuedAt: input.now,
        expiresAt:
          template.expiresAfterDays === null
            ? null
            : new Date(input.now.getTime() + template.expiresAfterDays * 86_400_000),
      },
      select: { id: true },
    });

    await this.notify.certificateEarned(tx, { id: certificate.id, userId: input.userId });
  }
}

/**
 * The code printed on a certificate, for somebody to type into /verify.
 *
 * The alphabet leaves out I, O, 0 and 1: this gets read off a PDF, possibly a
 * printed one, and a code that cannot be transcribed is a code that generates
 * support tickets. Grouped in fours for the same reason.
 *
 * `randomInt` rather than `Math.random` because the code is the only thing
 * standing between a stranger and a claim that somebody holds a qualification.
 */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function verificationCode(): string {
  const block = () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

  return `CL-${block()}-${block()}`;
}

/**
 * Retries on the vanishingly unlikely collision.
 *
 * Thirty-two characters to the eighth is about a million million, so this loop
 * effectively never runs twice — but the column is globally unique and a
 * collision would surface as a failed course completion, which is a miserable
 * thing to lose a learner's work to.
 */
async function uniqueVerificationCode(tx: Prisma.TransactionClient): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = verificationCode();
    const clash = await tx.certificate.findUnique({
      where: { verificationCode: code },
      select: { id: true },
    });
    if (!clash) return code;
  }

  throw new Error(
    "Could not generate an unused certificate verification code in five attempts, " +
      "which should be impossible — check that the code alphabet has not been shortened.",
  );
}
