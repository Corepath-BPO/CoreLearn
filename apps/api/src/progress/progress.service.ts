import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  COMPLETION_CLOCK_SLACK_SECONDS,
  CompletionCriteriaSchema,
  CourseCompletionSchema,
  PlayerUnitSchema,
  UnitContentSchema,
  creditableWatchSeconds,
  lockedUnitIds,
  minimumReadSeconds,
  requiredWatchSeconds,
  timedBlocksOf,
  type CourseCompletion,
  type Enrollment,
  type PageContent,
  type PlayerUnit,
  type RecordProgressRequest,
} from "@corelearn/contracts";

import { forbidden, lessonLocked, notAllowed, notFound } from "../common/api-error.js";
import { COURSE_SUMMARY_SELECT, toCourseSummary } from "../courses/course.mappers.js";
import {
  ENROLLMENT_SELECT,
  toEnrollment,
  toUnitProgress,
} from "../enrollments/enrollment.mappers.js";
import { POINTS, PointsService } from "../gamification/points.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import { COURSE_EDITING } from "../auth/permissions.js";
import { lessonLocks } from "./lesson-locks.js";
import { EnrollmentRollup } from "./rollup.service.js";
import { unreadyUnitIds } from "./unit-readiness.js";

/** A unit's content if it is a page, else null. */
function pageOf(content: unknown): PageContent | null {
  const parsed = UnitContentSchema.safeParse(content);
  return parsed.success && parsed.data.type === "PAGE" ? parsed.data : null;
}

/** Seconds by block id, as stored, or none for a row written before there were any. */
function secondsByBlock(value: unknown): Record<string, number> {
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
  ) {}

  /** Everything the player needs for one unit, in one response. */
  async unit(courseSlug: string, unitId: string): Promise<PlayerUnit> {
    const session = this.context.requireSession();

    return this.prisma.transaction(async (tx) => {
      const course = await tx.course.findFirst({
        where: { slug: courseSlug },
        select: { id: true, title: true, slug: true, status: true, lessonsInOrder: true },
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

      const allUnits = await tx.unit.findMany({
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

      // A learner does not see a lesson that is still being written; an author
      // previewing does, since it is their work in progress. DECISIONS 233.
      const unready = enrollment
        ? await unreadyUnitIds(tx, [course.id])
        : new Set<string>();
      const units = allUnits.filter((candidate) => !unready.has(candidate.id));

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
              blockWatched: true,
              completedAt: true,
            },
          })
        : null;

      /*
       * On a course whose lessons open in order, a learner's lesson is locked
       * until the ones before it are finished (DECISIONS 267). A locked one is
       * answered with its title and place but not its content: it has not
       * opened, and the content is what there would be to skip ahead to.
       */
      const completed =
        enrollment && course.lessonsInOrder
          ? new Set(
              (
                await tx.unitProgress.findMany({
                  where: { enrollmentId: enrollment.id, status: "COMPLETED" },
                  select: { unitId: true },
                })
              ).map((row) => row.unitId),
            )
          : null;
      const locked =
        completed === null
          ? new Set<string>()
          : lockedUnitIds(
              units.map((candidate) => candidate.id),
              completed,
            );
      const isLocked = locked.has(unit.id);
      const next = units[index + 1];
      const finishFirst =
        isLocked && completed !== null
          ? units.find((candidate) => !completed.has(candidate.id))
          : undefined;

      return PlayerUnitSchema.parse({
        unit: {
          id: unit.id,
          sectionId: unit.sectionId,
          title: unit.title,
          order: unit.order,
          type: unit.type,
          estimatedMinutes: unit.estimatedMinutes,
          content: isLocked ? null : UnitContentSchema.parse(unit.content),
          completionCriteria: CompletionCriteriaSchema.parse(unit.completionCriteria),
          isLocked,
        },
        unlockAfter: finishFirst
          ? { unitId: finishFirst.id, title: finishFirst.title }
          : null,
        nextUnitLocked: next !== undefined && locked.has(next.id),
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
                blockWatched: {},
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

      // A unit id from a different course is not a lesson of this enrolment,
      // and one still being written is not a lesson yet. DECISIONS 233.
      if (!unit || (await unreadyUnitIds(tx, [enrollment.courseId])).has(unit.id)) {
        throw notFound("That lesson");
      }

      // Nothing is recorded against a lesson that has not opened yet: not a
      // position, not an opening, not a finish. DECISIONS 267.
      const locks = await lessonLocks(tx, {
        courseId: enrollment.courseId,
        enrollmentId: enrollment.id,
      });
      if (locks.locked.has(unit.id)) {
        throw lessonLocked(locks.finishFirst?.title ?? null);
      }

      const completing = input.completed === true;

      const existing = await tx.unitProgress.findUnique({
        where: { enrollmentId_unitId: { enrollmentId: enrollment.id, unitId: unit.id } },
        select: {
          status: true,
          completedAt: true,
          blockPositions: true,
          blockWatched: true,
          watchCreditedAt: true,
          openedAt: true,
        },
      });

      // The first write for a lesson is the player opening it, and that is
      // when its minimum time starts. DECISIONS 268.
      const openedAt = existing?.openedAt ?? now;

      /*
       * A position reported for one of the page's video or audio blocks is
       * that block's. One with no block, on a page with exactly one, is that
       * one's — which is what a player opened before pages, still running in
       * somebody's tab, sends. One for a block that is not on this page is
       * dropped: it would only ever be checked against a duration it does not
       * have.
       */
      const stored = secondsByBlock(existing?.blockPositions);
      const page = pageOf(unit.content);
      const media =
        page?.blocks.filter(
          (block) => block.kind === "VIDEO" || block.kind === "AUDIO",
        ) ?? [];
      const blockId = input.blockId ?? (media.length === 1 ? media[0]?.id : undefined);
      const block = media.find((candidate) => candidate.id === blockId);
      const blockPositions =
        block !== undefined && input.positionSeconds !== undefined
          ? { ...stored, [block.id]: input.positionSeconds }
          : stored;

      /*
       * Watched time, credited no faster than real time allows (DECISIONS
       * 268). The player reports how far it has played without skipping; the
       * server credits that, but never more than the time since the last
       * credit — or since the lesson was opened — at the fastest speed the
       * player offers. So a request that claims a ten-minute video has been
       * watched is worth what the clock says, not what it says.
       *
       * The clock moves on with every report, whether or not it earned
       * anything: time spent re-watching the start is not saved up to spend
       * on the end.
       */
      const storedWatched = secondsByBlock(existing?.blockWatched);
      const crediting = block !== undefined && input.watchedSeconds !== undefined;
      const blockWatched = crediting
        ? {
            ...storedWatched,
            [block.id]: creditableWatchSeconds({
              credited: storedWatched[block.id] ?? 0,
              claimed: input.watchedSeconds ?? 0,
              durationSeconds: block.durationSeconds,
              elapsedSeconds:
                (now.getTime() - (existing?.watchCreditedAt ?? openedAt).getTime()) /
                1000,
            }),
          }
        : storedWatched;

      const alreadyDone = existing?.status === "COMPLETED";

      if (completing) {
        await this.assertCompletable(tx, {
          unit,
          userId: session.userId,
          blockWatched,
          openedAt,
          now,
          alreadyDone,
        });
      }

      await tx.unitProgress.upsert({
        where: { enrollmentId_unitId: { enrollmentId: enrollment.id, unitId: unit.id } },
        create: {
          enrollmentId: enrollment.id,
          unitId: unit.id,
          tenantId: enrollment.tenantId,
          status: completing ? "COMPLETED" : "IN_PROGRESS",
          positionSeconds: input.positionSeconds ?? 0,
          blockPositions,
          blockWatched,
          watchCreditedAt: crediting ? now : null,
          openedAt,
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
          blockWatched,
          ...(crediting ? { watchCreditedAt: now } : {}),
          openedAt,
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

      /*
       * The celebration, for the write that finished the course. Usually that
       * is this one. But a quiz passed, an assignment handed in or a survey
       * sent completes its lesson — and so, when it is the last, the course —
       * in its own service, and the player then reports the lesson here: by
       * now the course is already finished and `justCompleted` is false. That
       * case is recognised by the course having been finished at the very
       * moment this lesson was, moments ago. The points and certificate were
       * awarded by the rollup either way; this only reads them back.
       * DECISIONS 232.
       */
      const finishedByThisLesson =
        alreadyDone &&
        existing.completedAt !== null &&
        fresh.completedAt !== null &&
        existing.completedAt.getTime() === fresh.completedAt.getTime() &&
        now.getTime() - fresh.completedAt.getTime() < CELEBRATION_WINDOW_MS;

      const completion =
        outcome.justCompleted || finishedByThisLesson
          ? await this.celebration(tx, {
              userId: session.userId,
              courseId: enrollment.courseId,
              minutesSpent: outcome.minutesDone,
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
   * A page, whether it finishes on reaching its end or by Mark complete, needs
   * two things the server can check (DECISIONS 268): every video and audio
   * block that has to be played has been credited that far, and the page has
   * been open for its minimum time. Reaching the end of it is the player's
   * word: the server cannot see a screen, so it does not pretend to.
   */
  private async assertCompletable(
    tx: Prisma.TransactionClient,
    input: {
      unit: {
        id: string;
        title: string;
        estimatedMinutes: number;
        content: unknown;
        completionCriteria: unknown;
        quiz: { id: string } | null;
        assignment: { id: string } | null;
      };
      userId: string;
      /** Credited watched time by block, including this report's. */
      blockWatched: Record<string, number>;
      /** When the learner first opened the lesson. */
      openedAt: Date;
      now: Date;
      /** Finished already: a second finish changes nothing, so asks nothing. */
      alreadyDone: boolean;
    },
  ): Promise<void> {
    const criteria = CompletionCriteriaSchema.parse(input.unit.completionCriteria);

    switch (criteria.kind) {
      case "REACHED_END":
      case "MANUAL": {
        const page = pageOf(input.unit.content);
        // Finished before these rules, a page may hold no credited time; it
        // is not made unfinished, and finishing it again is a no-op.
        if (!page || input.alreadyDone) return;

        for (const block of timedBlocksOf(page)) {
          if ((input.blockWatched[block.id] ?? 0) < requiredWatchSeconds(block)) {
            throw notAllowed(
              `${block.kind === "VIDEO" ? "Watch" : "Listen to"} a little more to finish this lesson — ${String(
                block.requiredPercent,
              )}% of the ${block.kind === "VIDEO" ? "video" : "recording"} counts as done.`,
            );
          }
        }

        const minimum = minimumReadSeconds(input.unit.estimatedMinutes);
        const open = (input.now.getTime() - input.openedAt.getTime()) / 1000;
        if (open + COMPLETION_CLOCK_SLACK_SECONDS < minimum) {
          throw notAllowed(
            `Give this page a little longer: it can be finished in ${waitFor(minimum - open)}.`,
          );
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
   * The payload the celebration dialog draws, for a course just finished.
   *
   * Reads only. The points and the certificate were awarded by the rollup in
   * the same transaction, at the moment it decided the course was finished
   * (CourseFinish, DECISIONS 232) — so this reports them rather than earning
   * them, and asking twice cannot award anything twice.
   */
  private async celebration(
    tx: Prisma.TransactionClient,
    input: { userId: string; courseId: string; minutesSpent: number },
  ): Promise<CourseCompletion> {
    const [course, certificate] = await Promise.all([
      tx.course.findUniqueOrThrow({
        where: { id: input.courseId },
        select: { id: true, title: true, category: true },
      }),
      tx.certificate.findFirst({
        where: { userId: input.userId, courseId: input.courseId },
        select: { id: true },
      }),
    ]);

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
      pointsEarned: POINTS.COURSE_COMPLETED,
      /*
       * Always null for now. Badges carry their criteria as a sentence written
       * for the learner — "Finish three courses in a month" — and there is no
       * machine-readable rule to evaluate. Awarding one here would mean
       * inventing a rule the badge does not state.
       */
      badgeEarnedName: null,
      certificateId: certificate?.id ?? null,
      nextCourse: nextCourse === null ? null : toCourseSummary(nextCourse),
    });
  }
}

/** A short wait, as a learner would say it: "40 seconds", "1:15". */
function waitFor(seconds: number): string {
  const whole = Math.max(1, Math.ceil(seconds));
  if (whole < 60) return `${String(whole)} second${whole === 1 ? "" : "s"}`;
  return `${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * How long after a course was finished the lesson that finished it may still
 * open the celebration. The player reports a quiz, hand-in or survey lesson as
 * soon as its own service has answered, so this is seconds in practice; it is
 * a window rather than "ever" so that handing an assignment in again next week
 * does not throw confetti a second time.
 */
const CELEBRATION_WINDOW_MS = 2 * 60_000;
