import { Injectable } from "@nestjs/common";
import { Prisma } from "@corelearn/database";
import {
  type CursorParams,
  type MarkQuizAnswerRequest,
  type Paginated,
  type PendingAnswer,
  type QuestionResult,
  type Quiz,
  type QuizAnswer,
  type QuizAttempt,
  type QuizForLearner,
  type SaveQuizRequest,
} from "@corelearn/contracts";

import { assertCanEditCourse } from "../auth/course-access.js";
import { taughtBy } from "../auth/teaching.js";
import { conflict, forbidden, notAllowed, notFound } from "../common/api-error.js";
import { decodeCursor, paginate } from "../common/pagination.js";
import { PointsService } from "../gamification/points.service.js";
import { NotifyService } from "../notify/notify.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { assertLessonOpen, assertMayTakeQuiz } from "../progress/lesson-locks.js";
import { EnrollmentRollup } from "../progress/rollup.service.js";
import { logActivity } from "../reports/activity-log.js";
import { RequestContext, type SessionContext } from "../tenancy/request-context.js";
import { forLearner, gradeAnswer, scoreAttempt } from "./grading.js";
import {
  PENDING_ATTEMPT_SELECT,
  pendingAnswers,
  pendingAttemptsFor,
} from "./pending-answers.js";
import {
  ATTEMPT_SELECT,
  QUIZ_SELECT,
  storedAnswers,
  storedResults,
  toQuiz,
  toQuizAttempt,
} from "./quiz.mappers.js";

@Injectable()
export class QuizzesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly rollup: EnrollmentRollup,
    private readonly points: PointsService,
    private readonly notify: NotifyService,
  ) {}

  /**
   * The learner's copy: no answer key, and nothing in its stored order.
   *
   * Seeded by learner and quiz so a refetch does not rearrange the page
   * underneath somebody mid-drag.
   */
  async forLearner(quizId: string): Promise<QuizForLearner> {
    const session = this.context.requireSession();
    const quiz = await this.loadQuiz(quizId);
    await this.assertOpen(session.userId, quiz.unitId);

    return forLearner(quiz, `${session.userId}:${quiz.id}`);
  }

  /** The learner's own attempts, newest first. */
  async attempts(quizId: string): Promise<QuizAttempt[]> {
    const session = this.context.requireSession();

    const rows = await this.prisma.scoped.quizAttempt.findMany({
      where: { quizId, userId: session.userId },
      select: ATTEMPT_SELECT,
      orderBy: { attemptNumber: "desc" },
    });

    return rows.map(toQuizAttempt);
  }

  async start(quizId: string): Promise<QuizAttempt> {
    const session = this.context.requireSession();

    return this.createAttempt(quizId, session).catch(async (error: unknown) => {
      /*
       * Two presses of Start at once. Both counted the same attempts and both
       * asked for the next number; the unique index let one through. The
       * other press meant the same thing, so it gets the attempt the first
       * one opened rather than a 500 — or an attempt of its own, which would
       * spend one the learner never meant to use.
       */
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2002"
      ) {
        throw error;
      }
      const open = await this.prisma.scoped.quizAttempt.findFirst({
        where: { quizId, userId: session.userId, submittedAt: null },
        select: ATTEMPT_SELECT,
        orderBy: { attemptNumber: "desc" },
      });
      if (!open) throw conflict("That attempt was started already. Reload to see it.");
      return toQuizAttempt(open);
    });
  }

  private createAttempt(
    quizId: string,
    session: Pick<SessionContext, "userId" | "tenantId" | "role">,
  ): Promise<QuizAttempt> {
    return this.prisma.transaction(async (tx) => {
      const quiz = await tx.quiz.findUnique({
        where: { id: quizId },
        select: { id: true, unitId: true, attemptsAllowed: true },
      });

      if (!quiz) throw notFound("That quiz");
      await assertMayTakeQuiz(tx, session, quiz.unitId);

      const taken = await tx.quizAttempt.count({
        where: { quizId, userId: session.userId },
      });

      /*
       * Enforced here rather than only in the UI. "You have used all your
       * attempts" is a button the interface hides, and a hidden button is a
       * suggestion; this is the rule.
       */
      if (quiz.attemptsAllowed !== null && taken >= quiz.attemptsAllowed) {
        throw notAllowed(
          quiz.attemptsAllowed === 1
            ? "This quiz allows one attempt, and you have taken it."
            : `This quiz allows ${String(quiz.attemptsAllowed)} attempts, and you have taken them all.`,
        );
      }

      const created = await tx.quizAttempt.create({
        data: {
          quizId,
          userId: session.userId,
          tenantId: session.tenantId,
          attemptNumber: taken + 1,
          answers: [],
          results: [],
          score: 0,
          passed: false,
          awaitingMarking: false,
        },
        select: ATTEMPT_SELECT,
      });

      return toQuizAttempt(created);
    });
  }

  /**
   * Marks one answer, for a quiz that gives feedback as you go.
   *
   * This exists because the learner's copy has no answer key, so the browser
   * cannot mark its own work — which is the point. Instant feedback therefore
   * costs a round trip per question rather than being free.
   *
   * It is part of an attempt: the learner's own, still open. The first answer
   * checked for a question is kept on the attempt and is the one that counts
   * when it is submitted; asking again returns the verdict on that answer,
   * not on the new one. Otherwise this is an answer key with extra steps —
   * check each option in turn, outside any attempt, and submit the right one.
   */
  async checkAnswer(
    quizId: string,
    attemptId: string,
    answer: QuizAnswer,
  ): Promise<QuestionResult> {
    const session = this.context.requireSession();

    return this.prisma.transaction(async (tx) => {
      const attempt = await this.lockOpenAttempt(tx, attemptId, session.userId);
      if (attempt.quizId !== quizId) throw notFound("That attempt");

      const quiz = await this.loadQuiz(quizId, tx);
      await assertMayTakeQuiz(tx, session, quiz.unitId);

      if (quiz.feedbackMode !== "INSTANT") {
        /*
         * Refused for a quiz that gives feedback only at the end. Otherwise
         * this endpoint is an oracle: ask it about each option in turn and it
         * will tell you which one is right, before you commit an answer.
         */
        throw notAllowed("This quiz shows its feedback after you submit.");
      }

      const question = quiz.questions.find(
        (candidate) => candidate.id === answer.questionId,
      );

      if (!question) throw notFound("That question");

      const checked = storedAnswers(attempt.answers);
      const earlier = checked.find((stored) => stored.questionId === question.id);
      if (earlier) return gradeAnswer(question, earlier);

      await tx.quizAttempt.update({
        where: { id: attempt.id },
        data: { answers: [...checked, answer] },
      });

      return gradeAnswer(question, answer);
    });
  }

  /**
   * The attempt, locked for the rest of the transaction, if it is this
   * person's and has not been submitted. Locked so that a check and a submit
   * of the same attempt, or two checks of one question, take turns rather than
   * both reading it before either has written.
   */
  private async lockOpenAttempt(
    tx: Prisma.TransactionClient,
    attemptId: string,
    userId: string,
  ): Promise<{ id: string; quizId: string; answers: unknown }> {
    await tx.$queryRaw`SELECT id FROM quiz_attempts WHERE id = ${attemptId} FOR UPDATE`;

    const attempt = await tx.quizAttempt.findUnique({
      where: { id: attemptId },
      select: { id: true, quizId: true, userId: true, submittedAt: true, answers: true },
    });

    if (!attempt) throw notFound("That attempt");
    if (attempt.userId !== userId) throw forbidden();

    // An attempt is submitted once. Re-submitting would let somebody keep
    // trying answers against the same attempt until it passed.
    if (attempt.submittedAt !== null) {
      throw notAllowed("You have already submitted this attempt.");
    }

    return attempt;
  }

  /**
   * Marks a whole attempt and records what follows from it.
   *
   * Everything here is one transaction: the marks, the points, the unit that
   * the pass completes, and the enrolment rolled up behind it. A crash part
   * way through would otherwise leave a learner who passed a quiz on a course
   * that does not think they did.
   */
  async submit(attemptId: string, answers: QuizAnswer[]): Promise<QuizAttempt> {
    const session = this.context.requireSession();
    const now = new Date();

    return this.prisma.transaction(async (tx) => {
      const attempt = await this.lockOpenAttempt(tx, attemptId, session.userId);

      const quiz = await this.loadQuiz(attempt.quizId, tx);
      await assertMayTakeQuiz(tx, session, quiz.unitId);

      // An answer already checked stands: it is the one the learner was told
      // the verdict on, and sending a different one now would make checking a
      // free look at the key. See `checkAnswer`.
      const checked = storedAnswers(attempt.answers);
      const final = [
        ...checked,
        ...answers.filter(
          (answer) => !checked.some((stored) => stored.questionId === answer.questionId),
        ),
      ];
      const outcome = scoreAttempt(quiz.questions, final, quiz.passMark);

      const updated = await tx.quizAttempt.update({
        where: { id: attemptId },
        data: {
          answers: final,
          results: outcome.results,
          score: outcome.score,
          passed: outcome.passed,
          awaitingMarking: outcome.awaitingMarking,
          submittedAt: now,
        },
        select: ATTEMPT_SELECT,
      });

      if (outcome.passed) {
        await this.onPassed(tx, {
          quiz,
          userId: session.userId,
          tenantId: session.tenantId,
          score: outcome.score,
          now,
        });
      }

      // Passed or not — unless a person still has to read part of it.
      if (!outcome.awaitingMarking) {
        const unit = await tx.unit.findUniqueOrThrow({
          where: { id: quiz.unitId },
          select: { section: { select: { courseId: true } } },
        });
        await logActivity(tx, {
          tenantId: session.tenantId,
          actorId: session.userId,
          action: outcome.passed ? "QUIZ_PASSED" : "QUIZ_FAILED",
          targetType: "COURSE",
          targetId: unit.section.courseId,
          summary: outcome.passed ? `passed ${quiz.title}` : `did not pass ${quiz.title}`,
        });
      }

      return toQuizAttempt(updated);
    });
  }

  /**
   * Everything that follows a pass: the points, the unit it completes, and
   * the enrolment underneath.
   */
  private async onPassed(
    tx: Prisma.TransactionClient,
    input: {
      quiz: Quiz;
      userId: string;
      tenantId: string;
      score: number;
      now: Date;
    },
  ): Promise<void> {
    // Once per quiz, however many attempts it took. Points for passing are
    // for passing, not for passing again.
    const earlierPass = await tx.quizAttempt.count({
      where: {
        quizId: input.quiz.id,
        userId: input.userId,
        passed: true,
        submittedAt: { not: null },
      },
    });

    if (earlierPass <= 1) {
      await this.points.award(tx, {
        userId: input.userId,
        tenantId: input.tenantId,
        reason: "QUIZ_PASSED",
        description: `Passed ${input.quiz.title}`,
      });

      if (input.score === 100) {
        await this.points.award(tx, {
          userId: input.userId,
          tenantId: input.tenantId,
          reason: "PERFECT_QUIZ",
          description: `Full marks in ${input.quiz.title}`,
        });
      }
    }

    /*
     * Passing the quiz is what completes its unit, when that is the unit's
     * rule. Recorded here rather than by the client calling /progress
     * afterwards, because the two would be separate requests and the second
     * one can be lost.
     */
    const unit = await tx.unit.findUnique({
      where: { id: input.quiz.unitId },
      select: {
        id: true,
        completionCriteria: true,
        section: { select: { courseId: true } },
      },
    });

    if (!unit) return;

    const enrollment = await tx.enrollment.findUnique({
      where: {
        userId_courseId: { userId: input.userId, courseId: unit.section.courseId },
      },
      select: { id: true },
    });

    // Somebody can take a quiz on a course they are not enrolled on only if
    // something else is wrong; either way there is no progress to record.
    if (!enrollment) return;

    await tx.unitProgress.upsert({
      where: { enrollmentId_unitId: { enrollmentId: enrollment.id, unitId: unit.id } },
      create: {
        enrollmentId: enrollment.id,
        unitId: unit.id,
        tenantId: input.tenantId,
        status: "COMPLETED",
        positionSeconds: 0,
        completedAt: input.now,
      },
      update: { status: "COMPLETED", completedAt: input.now },
    });

    await this.rollup.recompute(tx, enrollment.id, input.now);
  }

  /**
   * The authoring side: the quiz with its answer key.
   *
   * Only for somebody who may edit the course it is on. `course:edit` alone
   * let any instructor read the key to any quiz in the organisation, or
   * overwrite it, which every other authoring route already refused.
   */
  async forAuthor(quizId: string): Promise<Quiz> {
    return this.prisma.transaction(async (tx) => {
      await this.assertCanEditQuiz(tx, quizId);
      return this.loadQuiz(quizId, tx);
    });
  }

  /**
   * Replaces a quiz's settings and its whole question list.
   *
   * Wholesale, as the contract describes: the builder edits the set on one
   * screen, and a per-question endpoint would need its own ordering and id
   * allocation for no benefit. Sending the list is atomic, and a half-saved
   * quiz is not a state worth supporting.
   */
  async save(input: SaveQuizRequest): Promise<Quiz> {
    return this.prisma.transaction(async (tx) => {
      await this.assertCanEditQuiz(tx, input.quizId);

      const existing = await tx.quiz.findUnique({
        where: { id: input.quizId },
        select: { id: true, questions: { select: { id: true } } },
      });

      if (!existing) throw notFound("That quiz");

      // Widened to plain strings: the ids on the request are branded and the
      // ones from the database are not, and this set is compared against both.
      const keeping = new Set<string>(input.questions.map((question) => question.id));
      const removing = existing.questions
        .map((question) => question.id)
        .filter((id) => !keeping.has(id));

      /*
       * A question with a written answer waiting to be read cannot be removed.
       *
       * Attempts store their answers and results as documents, with no foreign
       * key to lean on — so deleting the question would not fail, it would
       * quietly drop that answer out of the marking queue and leave the
       * attempt `awaitingMarking` for ever, unmarkable and unpassable.
       *
       * Refusing is blunt and it blocks an author behind somebody else's
       * marking backlog. It is still the better of the two: the alternative
       * strands a learner's attempt in a state nothing can get it out of.
       */
      if (removing.length > 0) {
        const waiting = await tx.quizAttempt.findMany({
          where: { quizId: input.quizId, awaitingMarking: true },
          select: { results: true },
        });

        const stuck = waiting.some((attempt) =>
          storedResults(attempt.results).some(
            (result) => result.needsMarking && removing.includes(result.questionId),
          ),
        );

        if (stuck) {
          throw conflict(
            "Someone has answered a question you are removing and it has not been marked yet. " +
              "Clear the marking queue first, then save.",
          );
        }
      }

      await tx.quiz.update({
        where: { id: input.quizId },
        data: {
          title: input.title,
          passMark: input.passMark,
          timeLimitSeconds: input.timeLimitSeconds,
          attemptsAllowed: input.attemptsAllowed,
          shuffleQuestions: input.shuffleQuestions,
          feedbackMode: input.feedbackMode,
        },
      });

      await tx.question.deleteMany({ where: { quizId: input.quizId } });

      /*
       * Recreated rather than upserted, with the ids the builder sent, so a
       * question that was only reordered keeps its id — which is what past
       * attempts' stored results refer to.
       */
      for (const [order, question] of input.questions.entries()) {
        const { id, prompt, explanation, points, type, ...body } = question;

        await tx.question.create({
          data: {
            id,
            quizId: input.quizId,
            tenantId: this.context.tenantId(),
            order,
            type,
            prompt,
            explanation,
            points,
            body,
          },
        });
      }

      /*
       * Whether learners can see this quiz depends on its questions — one with
       * none, or one without a right answer, is hidden from them (DECISIONS
       * 233) — so saving them can change what everybody on the course has
       * left. Recomputed here because a quiz is saved outside the builder's
       * other writes, which recompute through CourseRecalc.
       */
      const owner = await tx.quiz.findUniqueOrThrow({
        where: { id: input.quizId },
        select: {
          unitId: true,
          unit: { select: { section: { select: { courseId: true } } } },
        },
      });

      /*
       * A quiz's title is its lesson's. They were two fields with the same
       * label, and renaming the quiz left the lesson — the name learners and
       * the outline see — "New quiz". DECISIONS 237.
       */
      await tx.unit.update({ where: { id: owner.unitId }, data: { title: input.title } });
      const enrolled = await tx.enrollment.findMany({
        where: { courseId: owner.unit.section.courseId },
        select: { id: true },
      });
      for (const enrollment of enrolled) {
        await this.rollup.recompute(tx, enrollment.id);
      }

      return this.loadQuiz(input.quizId, tx);
    });
  }

  /** Written answers nobody has read yet, oldest first. See pending-answers.ts. */
  async markingQueue(params: CursorParams = {}): Promise<Paginated<PendingAnswer>> {
    const page = decodeCursor(params.cursor, params.limit);

    const attempts = await this.prisma.scoped.quizAttempt.findMany({
      where: pendingAttemptsFor(this.context.teacherId()),
      select: PENDING_ATTEMPT_SELECT,
      orderBy: { submittedAt: "asc" },
    });

    const pending = pendingAnswers(attempts);
    const slice = pending.slice(page.skip, page.skip + page.take);
    return paginate(slice, pending.length, page);
  }

  /** Marks one written answer and rescores the attempt it belongs to. */
  async markAnswer(input: MarkQuizAnswerRequest): Promise<QuizAttempt> {
    const now = new Date();

    return this.prisma.transaction(async (tx) => {
      const attempt = await tx.quizAttempt.findUnique({
        where: { id: input.attemptId },
        select: {
          id: true,
          quizId: true,
          userId: true,
          answers: true,
          results: true,
          tenantId: true,
        },
      });

      if (!attempt) throw notFound("That attempt");

      // An instructor marks their own courses' answers. DECISIONS 216.
      const teacherId = this.context.teacherId();
      if (teacherId !== null) {
        const theirs = await tx.quiz.count({
          where: {
            id: attempt.quizId,
            unit: { section: { course: taughtBy(teacherId) } },
          },
        });
        if (theirs === 0) throw forbidden();
      }

      const quiz = await this.loadQuiz(attempt.quizId, tx);
      const question = quiz.questions.find(
        (candidate) => candidate.id === input.questionId,
      );

      if (!question) throw notFound("That question");

      if (input.pointsAwarded > question.points) {
        throw notAllowed(
          `That question is worth ${String(question.points)} points, so it cannot be given ${String(input.pointsAwarded)}.`,
        );
      }

      const results = storedResults(attempt.results).map((result) =>
        result.questionId === input.questionId
          ? {
              ...result,
              correct: input.pointsAwarded > 0,
              pointsAwarded: input.pointsAwarded,
              needsMarking: false,
              markerComment: input.comment,
            }
          : result,
      );

      /*
       * Rescored over everything once nothing is waiting, as the contract
       * describes: while marking is outstanding the score covers only the
       * automatically marked part, and it is recalculated over the whole
       * paper when the last written answer has been read.
       */
      const stillWaiting = results.some((result) => result.needsMarking);
      const available = quiz.questions.reduce(
        (sum, candidate) =>
          sum +
          (results.find((result) => result.questionId === candidate.id)?.needsMarking
            ? 0
            : candidate.points),
        0,
      );
      const earned = results.reduce((sum, result) => sum + result.pointsAwarded, 0);
      const score = available === 0 ? 0 : Math.round((earned / available) * 100);
      const passed = !stillWaiting && score >= quiz.passMark;

      const updated = await tx.quizAttempt.update({
        where: { id: attempt.id },
        data: { results, score, passed, awaitingMarking: stillWaiting },
        select: ATTEMPT_SELECT,
      });

      if (passed) {
        await this.onPassed(tx, {
          quiz,
          userId: attempt.userId,
          tenantId: attempt.tenantId,
          score,
          now,
        });
      }

      // Once the last written answer is read, not after each: the learner
      // cares about the result, and the result only exists now.
      if (!stillWaiting) {
        await this.notify.attemptMarked(tx, { id: attempt.id, userId: attempt.userId });
      }

      return toQuizAttempt(updated);
    });
  }

  /** The quiz's course is one this person may edit. See `assertCanEditCourse`. */
  private async assertCanEditQuiz(
    tx: Prisma.TransactionClient,
    quizId: string,
  ): Promise<void> {
    const owner = await tx.quiz.findUnique({
      where: { id: quizId },
      select: { unit: { select: { section: { select: { courseId: true } } } } },
    });
    if (!owner) throw notFound("That quiz");
    await assertCanEditCourse(
      tx,
      this.context.requireSession(),
      owner.unit.section.courseId,
    );
  }

  /** A quiz on a lesson that has not opened yet is not taken. DECISIONS 267. */
  private async assertOpen(userId: string, unitId: string): Promise<void> {
    await this.prisma.transaction((tx) => assertLessonOpen(tx, { userId, unitId }));
  }

  private async loadQuiz(quizId: string, tx?: Prisma.TransactionClient): Promise<Quiz> {
    const client = tx ?? this.prisma.scoped;

    const row = await client.quiz.findUnique({
      where: { id: quizId },
      select: QUIZ_SELECT,
    });

    if (!row) throw notFound("That quiz");
    return toQuiz(row);
  }
}
