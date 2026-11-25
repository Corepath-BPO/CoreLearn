import { randomInt } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";

import { PointsService } from "../gamification/points.service.js";
import { NotifyService } from "../notify/notify.service.js";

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

    await this.issueCertificate(tx, {
      userId: enrollment.userId,
      tenantId: enrollment.tenantId,
      courseId: enrollment.courseId,
      courseTitle: enrollment.course.title,
      templateId: enrollment.course.certificateTemplateId,
      now: input.now,
    });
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

    // Finishing a course twice does not issue a second certificate.
    const existing = await tx.certificate.findFirst({
      where: { userId: input.userId, courseId: input.courseId },
      select: { id: true },
    });
    if (existing) return;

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
        pathId: null,
        templateId: template.id,
        title: input.courseTitle,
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
