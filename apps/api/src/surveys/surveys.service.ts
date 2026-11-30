import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  SurveyAnswerSchema,
  SurveyContentSchema,
  SurveyResultsSchema,
  surveyAnswersProblem,
  tallySurvey,
  type SubmitSurveyRequest,
  type SurveyResults,
} from "@corelearn/contracts";
import { z } from "zod";

import { assertTeaches } from "../auth/teaching.js";
import { conflict, notAllowed, notFound } from "../common/api-error.js";
import { USER_SUMMARY_SELECT, iso, toUserSummary } from "../common/mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { assertLessonOpen } from "../progress/lesson-locks.js";
import { EnrollmentRollup } from "../progress/rollup.service.js";
import { RequestContext } from "../tenancy/request-context.js";

/**
 * Surveys: answers in, totals out. DECISIONS 217.
 *
 * A response is one person's, once — held to once by the unit's progress
 * rather than by the response, so an anonymous response can leave out who
 * gave it and still not be given twice.
 */
@Injectable()
export class SurveysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly rollup: EnrollmentRollup,
  ) {}

  async submit(input: SubmitSurveyRequest): Promise<void> {
    const session = this.context.requireSession();
    const now = new Date();

    await this.prisma.transaction(async (tx) => {
      const { unit, survey } = await this.survey(tx, input.unitId);

      const enrollment = await tx.enrollment.findUnique({
        where: {
          userId_courseId: { userId: session.userId, courseId: unit.section.courseId },
        },
        select: { id: true },
      });
      // Somebody previewing a course they build is not on it, and a preview
      // records nothing.
      if (!enrollment)
        throw notAllowed("Only people on the course can answer its survey.");
      await assertLessonOpen(tx, { userId: session.userId, unitId: unit.id });

      const progress = await tx.unitProgress.findUnique({
        where: { enrollmentId_unitId: { enrollmentId: enrollment.id, unitId: unit.id } },
        select: { status: true },
      });
      if (progress?.status === "COMPLETED") {
        throw conflict("You have already answered this survey.");
      }

      const problem = surveyAnswersProblem(survey, input.answers);
      if (problem) throw notAllowed(problem);

      await tx.surveyResponse.create({
        data: {
          tenantId: session.tenantId,
          unitId: unit.id,
          userId: survey.anonymous ? null : session.userId,
          answers: input.answers,
          submittedAt: now,
        },
      });

      await tx.unitProgress.upsert({
        where: { enrollmentId_unitId: { enrollmentId: enrollment.id, unitId: unit.id } },
        create: {
          enrollmentId: enrollment.id,
          unitId: unit.id,
          tenantId: session.tenantId,
          status: "COMPLETED",
          positionSeconds: 0,
          completedAt: now,
        },
        update: { status: "COMPLETED", completedAt: now },
      });

      await this.rollup.recompute(tx, enrollment.id, now);
    });
  }

  /** For the course's administrators and instructors; an instructor's own courses. */
  async results(unitId: string): Promise<SurveyResults> {
    return this.prisma.transaction(async (tx) => {
      const { unit, survey } = await this.survey(tx, unitId);
      await assertTeaches(tx, this.context.teacherId(), unit.section.courseId);

      const rows = await tx.surveyResponse.findMany({
        where: { unitId },
        select: {
          answers: true,
          submittedAt: true,
          user: { select: USER_SUMMARY_SELECT },
        },
        orderBy: { submittedAt: "desc" },
      });

      /*
       * Whether to say who is decided now, by the survey as it is: switched
       * to anonymous after some answered, their names are no longer shown.
       */
      const responses = rows.map((row) => ({
        answers: z.array(SurveyAnswerSchema).parse(row.answers),
        who: survey.anonymous || !row.user ? null : toUserSummary(row.user),
        submittedAt: iso(row.submittedAt),
      }));

      return SurveyResultsSchema.parse({
        unitId,
        anonymous: survey.anonymous,
        responseCount: responses.length,
        questions: tallySurvey(survey, responses),
        respondents: survey.anonymous
          ? null
          : responses.flatMap((response) =>
              response.who
                ? [{ user: response.who, submittedAt: response.submittedAt }]
                : [],
            ),
      });
    });
  }

  private async survey(tx: Prisma.TransactionClient, unitId: string) {
    const unit = await tx.unit.findUnique({
      where: { id: unitId },
      select: { id: true, content: true, section: { select: { courseId: true } } },
    });
    if (!unit) throw notFound("That survey");

    const survey = SurveyContentSchema.safeParse(unit.content);
    if (!survey.success) throw notFound("That survey");

    return { unit, survey: survey.data };
  }
}
