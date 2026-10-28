import { randomInt } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  CompletionCriteriaSchema,
  CourseCompletionSchema,
  PlayerUnitSchema,
  UnitContentSchema,
  timedBlocksOf,
  type CourseCompletion,
  type Enrollment,
  type PageContent,
  type PlayerUnit,
  type RecordProgressRequest,
} from "@corelearn/contracts";

import { forbidden, notAllowed, notFound } from "../common/api-error.js";
import { COURSE_SUMMARY_SELECT, toCourseSummary } from "../courses/course.mappers.js";
import {
  ENROLLMENT_SELECT,
  toEnrollment,
  toUnitProgress,
} from "../enrollments/enrollment.mappers.js";
import { PointsService } from "../gamification/points.service.js";
import { NotifyService } from "../notify/notify.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import { COURSE_EDITING } from "../auth/permissions.js";
import { EnrollmentRollup } from "./rollup.service.js";

/** A unit's content if it is a page, else null. */
function pageOf(content: unknown): PageContent | null {
  const parsed = UnitContentSchema.safeParse(content);
  return parsed.success && parsed.data.type === "PAGE" ? parsed.data : null;
}

/** The stored block positions, or none for a row written before there were any. */
function positionsOf(value: unknown): Record<string, number> {
  if (value === null || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] => typeof entry[1] === "number",
    ),
  );
}

/**
 * Playing a unit, and recording that it was played.
 *
 * Every write here runs in one transaction with the rollup that follows it,
 * because the enrolment's stored totals are only true if they were written
 * alongside the progress that changed them.
 */
@Injectable()
export class ProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly rollup: EnrollmentRollup,
    private readonly points: PointsService,
    private readonly notify: NotifyService,
  ) {}

  /** Everything the player needs for one unit, in one response. */
  async unit(courseSlug: string, unitId: string): Promise<PlayerUnit> {
    const session = this.context.requireSession();

    return this.prisma.transaction(async (tx) => {
      const course = await tx.course.findFirst({
        where: { slug: courseSlug },
        select: { id: true, title: true, slug: true, status: true },
      });

      if (!course) throw notFound("That course");

      const enrolled = await tx.enrollment.findUnique({
        where: { userId_courseId: { userId: session.userId, courseId: course.id } },
        select: ENROLLMENT_SELECT,
      });

      // Not a 403. Somebody who is not enrolled has not been refused access to
      // a lesson, they have asked for a page that does not exist for them —
      // unless they build courses, when it is a preview of what learners get.
      // On a draft there is no learner, enrolled or not: only a preview.
      const enrollment = course.status === "DRAFT" ? null : enrolled;
      const previewing =
        !enrollment && COURSE_EDITING.some((p) => session.permissions.includes(p));
      if (!enrollment && !previewing) throw notFound("That lesson");

      const units = await tx.unit.findMany({
        where: { section: { courseId: course.id } },
        select: {
          id: true,
          sectionId: true,
          title: true,
          order: true,
          type: true,
          estimatedMinutes: true,
          content: true,
          completionCriteria: true,
          section: { select: { title: true, order: true } },
        },
        orderBy: [{ section: { order: "asc" } }, { order: "asc" }],
      });

      const index = units.findIndex((candidate) => candidate.id === unitId);
      if (index === -1) throw notFound("That lesson");

      const unit = units[index]!;

      const progress = enrollment
        ? await tx.unitProgress.findUnique({
            where: { enrollmentId_unitId: { enrollmentId: enrollment.id, unitId } },
            select: {
              enrollmentId: true,
              unitId: true,
              status: true,
              positionSeconds: true,
              blockPositions: true,
              completedAt: true,
            },
          })
        : null;

      return PlayerUnitSchema.parse({
        unit: {
          id: unit.id,
          sectionId: unit.sectionId,
          title: unit.title,
          order: unit.order,
          type: unit.type,
          estimatedMinutes: unit.estimatedMinutes,
          content: UnitContentSchema.parse(unit.content),
          completionCriteria: CompletionCriteriaSchema.parse(unit.completionCriteria),
          isLocked: false,
        },
        courseId: course.id,
        courseTitle: course.title,
        courseSlug: course.slug,
        sectionTitle: unit.section.title,
        enrollment: enrollment ? toEnrollment(enrollment) : null,
        // A unit nobody has opened has no row yet, and the player needs
        // something to resume from rather than a null it has to handle.
        progress: enrollment
          ? toUnitProgress(
              progress ?? {
                enrollmentId: enrollment.id,
                unitId,
                status: "NOT_STARTED",
                positionSeconds: 0,
                blockPositions: {},
                completedAt: null,
              },
            )
          : null,
        previousUnitId: units[index - 1]?.id ?? null,
        nextUnitId: units[index + 1]?.id ?? null,
        index,
        totalUnits: units.length,
      });
    });
  }

  /**
   * Saves where somebody got to, and optionally that they finished.
   *
   * Called often — a video player reports its position every few seconds —
   * so it does the minimum: one upsert and one rollup.
   */
  async record(input: RecordProgressRequest): Promise<Enrollment> {
    const result = await this.completeUnit(input);
    return result.enrollment;
  }

  /**
   * The same write, but reporting whether it finished the course.
   *
   * One method underneath both, because "record progress" and "record
   * progress, and by the way that was the last unit" are the same write and
   * splitting them would mean two places that can disagree about when a
   * course is complete.
   */
  async completeUnit(input: RecordProgressRequest): Promise<{
    enrollment: Enrollment;
    completion: CourseCompletion | null;
  }> {
    const session = this.context.requireSession();
    const now = new Date();

    return this.prisma.transaction(async (tx) => {
      const enrollment = await tx.enrollment.findUnique({
        where: { id: input.enrollmentId },
        select: { id: true, userId: true, courseId: true, tenantId: true },
      });

      if (!enrollment) throw notFound("That enrolment");

      /*
       * A learner may only record their own progress, and this is the check
       * that says so. Row-level security keeps one organisation out of
       * another's data; it says nothing about one colleague and the next.
       */
      if (enrollment.userId !== session.userId) throw forbidden();

      const unit = await tx.unit.findFirst({
        where: { id: input.unitId, section: { courseId: enrollment.courseId } },
        select: {
          id: true,
          title: true,
          estimatedMinutes: true,
          content: true,
          completionCriteria: true,
          quiz: { select: { id: true } },
          assignment: { select: { id: true } },
        },
      });

      // A unit id from a different course is not a lesson of this enrolment.
      if (!unit) throw notFound("That lesson");

      const completing = input.completed === true;

      const existing = await tx.unitProgress.findUnique({
        where: { enrollmentId_unitId: { enrollmentId: enrollment.id, unitId: unit.id } },
        select: { status: true, completedAt: true, blockPositions: true },
      });

      /*
       * A position reported for one of the page's video or audio blocks is
       * that block's. One with no block, on a page with exactly one, is that
       * one's — which is what a player opened before pages, still running in
       * somebody's tab, sends. One for a block that is not on this page is
       * dropped: it would only ever be checked against a duration it does not
       * have.
       */
      const stored = positionsOf(existing?.blockPositions);
      const page = pageOf(unit.content);
      const media =
        page?.blocks.filter(
          (block) => block.kind === "VIDEO" || block.kind === "AUDIO",
        ) ?? [];
      const blockId = input.blockId ?? (media.length === 1 ? media[0]?.id : undefined);
      const blockPositions =
        blockId !== undefined &&
        input.positionSeconds !== undefined &&
        media.some((block) => block.id === blockId)
          ? { ...stored, [blockId]: input.positionSeconds }
          : stored;

      if (completing) {
        await this.assertCompletable(tx, {
          unit,
          userId: session.userId,
          blockPositions,
          storedPositions: stored,
        });
      }

      const alreadyDone = existing?.status === "COMPLETED";

      await tx.unitProgress.upsert({
        where: { enrollmentId_unitId: { enrollmentId: enrollment.id, unitId: unit.id } },
        create: {
          enrollmentId: enrollment.id,
          unitId: unit.id,
          tenantId: enrollment.tenantId,
          status: completing ? "COMPLETED" : "IN_PROGRESS",
          positionSeconds: input.positionSeconds ?? 0,
          blockPositions,
          completedAt: completing ? now : null,
        },
        update: {
          // Never demoted. Scrubbing back through a video you have finished
          // does not un-finish it.
          status: completing || alreadyDone ? "COMPLETED" : "IN_PROGRESS",
          ...(input.positionSeconds === undefined
            ? {}
            : { positionSeconds: input.positionSeconds }),
          blockPositions,
          completedAt: alreadyDone ? existing.completedAt : completing ? now : null,
        },
      });

      await tx.enrollment.update({
        where: { id: enrollment.id },
        data: {
          lastUnitId: unit.id,
          ...(input.positionSeconds === undefined
            ? {}
            : { lastPositionSeconds: input.positionSeconds }),
        },
      });

      // Points for the unit, once. Re-completing something earns nothing,
      // which is what stops a replayed video from being a points machine.
      if (completing && !alreadyDone) {
        await this.points.award(tx, {
          userId: session.userId,
          tenantId: enrollment.tenantId,
          reason: "UNIT_COMPLETED",
          description: `Completed ${unit.title}`,
        });
      }

      const outcome = await this.rollup.recompute(tx, enrollment.id, now);

      const fresh = await tx.enrollment.findUniqueOrThrow({
        where: { id: enrollment.id },
        select: ENROLLMENT_SELECT,
      });

      const completion = outcome.justCompleted
        ? await this.celebrate(tx, {
            enrollmentId: enrollment.id,
            userId: session.userId,
            tenantId: enrollment.tenantId,
            courseId: enrollment.courseId,
            minutesSpent: outcome.minutesDone,
            now,
          })
        : null;

      return { enrollment: toEnrollment(fresh), completion };
    });
  }

  /**
   * Refuses to mark a unit complete when its own rule has not been met.
   *
   * Without this, `{ completed: true }` is taken on faith — and a learner who
   * sends it for every unit of a course finishes it, earns the points and is
   * issued a certificate, having done none of the work. `completionCriteria`
   * exists on the contract precisely to stop that, and honouring it is the
   * difference between a record of learning and a record of POST requests.
   *
   * Reaching the end of a page and a manual tick are taken on trust: there is
   * nothing the server can check, and pretending otherwise would mean inventing
   * a signal the client would then have to fake. What it can check is a page's
   * video and audio blocks that have to be played through (`requiredPercent`).
   */
  private async assertCompletable(
    tx: Prisma.TransactionClient,
    input: {
      unit: {
        id: string;
        title: string;
        content: unknown;
        completionCriteria: unknown;
        quiz: { id: string } | null;
        assignment: { id: string } | null;
      };
      userId: string;
      /** With the position being reported now, if it is a block's. */
      blockPositions: Record<string, number>;
      /** As saved before this report. */
      storedPositions: Record<string, number>;
    },
  ): Promise<void> {
    const criteria = CompletionCriteriaSchema.parse(input.unit.completionCriteria);

    switch (criteria.kind) {
      case "REACHED_END":
      case "MANUAL": {
        const page = pageOf(input.unit.content);
        if (!page) return;

        for (const block of timedBlocksOf(page)) {
          // The larger of the saved and the reported, because a player that
          // has been scrubbed backwards still reports a smaller number — and
          // rewinding to re-watch something is not undoing having watched it.
          const reached = Math.max(
            input.storedPositions[block.id] ?? 0,
            input.blockPositions[block.id] ?? 0,
          );
          const needed = (block.durationSeconds * (block.requiredPercent ?? 0)) / 100;

          if (reached < needed) {
            throw notAllowed(
              `${block.kind === "VIDEO" ? "Watch" : "Listen to"} a little more to finish this lesson — ${String(
                block.requiredPercent,
              )}% of the ${block.kind === "VIDEO" ? "video" : "recording"} counts as done.`,
            );
          }
        }
        return;
      }

      case "PASSED_QUIZ": {
        if (!input.unit.quiz) return;

        const passed = await tx.quizAttempt.findFirst({
          where: { quizId: input.unit.quiz.id, userId: input.userId, passed: true },
          select: { id: true },
        });

        if (!passed) {
          throw notAllowed("Pass the quiz to finish this lesson.");
        }
        return;
      }

      case "SUBMITTED": {
        /*
         * A survey is finished by sending its answers, which completes the
         * unit there and then — the progress, not the response, says who
         * answered, so an anonymous one is checked the same way. This is the
         * player's follow-up, for the celebration. DECISIONS 217.
         */
        if ((input.unit.content as { type?: unknown } | null)?.type === "SURVEY") {
          const answered = await tx.unitProgress.findFirst({
            where: {
              unitId: input.unit.id,
              status: "COMPLETED",
              enrollment: { userId: input.userId },
            },
            select: { status: true },
          });
          if (!answered) throw notAllowed("Send in your answers to finish this survey.");
          return;
        }
        if (!input.unit.assignment) return;

        const submitted = await tx.submission.findFirst({
          where: { assignmentId: input.unit.assignment.id, userId: input.userId },
          select: { id: true },
        });

        if (!submitted) {
          throw notAllowed("Send your work in to finish this lesson.");
        }
        return;
      }
    }
  }

  /**
   * Everything that happens the moment a course is finished: the points, the
   * certificate, and the payload the celebration dialog draws.
   */
  private async celebrate(
    tx: Prisma.TransactionClient,
    input: {
      enrollmentId: string;
      userId: string;
      tenantId: string;
      courseId: string;
      minutesSpent: number;
      now: Date;
    },
  ): Promise<CourseCompletion> {
    const course = await tx.course.findUniqueOrThrow({
      where: { id: input.courseId },
      select: { id: true, title: true, category: true, certificateTemplateId: true },
    });

    const pointsEarned = await this.points.award(tx, {
      userId: input.userId,
      tenantId: input.tenantId,
      reason: "COURSE_COMPLETED",
      description: `Finished ${course.title}`,
    });

    const certificateId = await this.issueCertificate(tx, {
      ...input,
      courseTitle: course.title,
      templateId: course.certificateTemplateId,
    });

    /*
     * What to offer next: another published course in the same category they
     * are not already on. Same category because somebody who just finished
     * "Giving Feedback That Lands" is more likely to want another leadership
     * course than a randomly chosen one.
     */
    const nextCourse = await tx.course.findFirst({
      where: {
        status: "PUBLISHED",
        visibility: "CATALOG",
        category: course.category,
        id: { not: course.id },
        enrollments: { none: { userId: input.userId } },
      },
      select: COURSE_SUMMARY_SELECT,
      orderBy: { title: "asc" },
    });

    return CourseCompletionSchema.parse({
      courseTitle: course.title,
      minutesSpent: input.minutesSpent,
      pointsEarned,
      /*
       * Always null for now. Badges carry their criteria as a sentence written
       * for the learner — "Finish three courses in a month" — and there is no
       * machine-readable rule to evaluate. Awarding one here would mean
       * inventing a rule the badge does not state.
       */
      badgeEarnedName: null,
      certificateId,
      nextCourse: nextCourse === null ? null : toCourseSummary(nextCourse),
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
  ): Promise<string | null> {
    if (input.templateId === null) return null;

    const existing = await tx.certificate.findFirst({
      where: { userId: input.userId, courseId: input.courseId },
      select: { id: true },
    });

    // Finishing a course twice does not issue a second certificate.
    if (existing) return existing.id;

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

    return certificate.id;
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
