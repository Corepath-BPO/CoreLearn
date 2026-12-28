import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import {
  CursorParamsSchema,
  MarkQuizAnswerRequestSchema,
  QuizAnswerSchema,
  SaveQuizRequestSchema,
  type CursorParams,
  type MarkQuizAnswerRequest,
  type Paginated,
  type PendingAnswer,
  type QuestionResult,
  type Quiz,
  type QuizAttempt,
  type QuizForLearner,
  type SaveQuizRequest,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { QuizzesService } from "./quizzes.service.js";

const SubmitAttemptSchema = z.object({ answers: z.array(QuizAnswerSchema) });
type SubmitAttempt = z.infer<typeof SubmitAttemptSchema>;

/** Checked within an attempt, which keeps the answer. See `checkAnswer`. */
const CheckAnswerSchema = z.object({
  attemptId: z.string().min(1),
  answer: QuizAnswerSchema,
});
type CheckAnswer = z.infer<typeof CheckAnswerSchema>;

const MarkingQueueQuerySchema = CursorParamsSchema.extend({
  limit: z.coerce.number().int().positive().max(100).optional(),
});

@Controller({ path: "quizzes", version: "1" })
export class QuizzesController {
  constructor(private readonly quizzes: QuizzesService) {}

  /*
   * The fixed segments come first. Express matches in registration order, so
   * `marking-queue` declared after `:quizId` would be read as a quiz whose id
   * is "marking-queue".
   */

  /** Written answers nobody has read yet. */
  @RequirePermission("submission:grade")
  @Get("marking-queue")
  markingQueue(
    @Query(zodQuery(MarkingQueueQuerySchema)) params: CursorParams,
  ): Promise<Paginated<PendingAnswer>> {
    return this.quizzes.markingQueue(params);
  }

  /** Replaces a quiz wholesale. Same permission as editing the course. */
  @RequirePermission("course:edit", "course:create")
  @Post("save")
  @HttpCode(HttpStatus.OK)
  save(@Body(zodBody(SaveQuizRequestSchema)) body: SaveQuizRequest): Promise<Quiz> {
    return this.quizzes.save(body);
  }

  @RequirePermission("submission:grade")
  @Post("mark")
  @HttpCode(HttpStatus.OK)
  markAnswer(
    @Body(zodBody(MarkQuizAnswerRequestSchema)) body: MarkQuizAnswerRequest,
  ): Promise<QuizAttempt> {
    return this.quizzes.markAnswer(body);
  }

  @Post("attempts/:attemptId/submit")
  @HttpCode(HttpStatus.OK)
  submit(
    @Param("attemptId") attemptId: string,
    @Body(zodBody(SubmitAttemptSchema)) body: SubmitAttempt,
  ): Promise<QuizAttempt> {
    return this.quizzes.submit(attemptId, body.answers);
  }

  /** The learner's copy — no answer key, nothing in its stored order. */
  @Get(":quizId/learner")
  forLearner(@Param("quizId") quizId: string): Promise<QuizForLearner> {
    return this.quizzes.forLearner(quizId);
  }

  /**
   * The author's copy, with the key. Behind a permission for the obvious
   * reason: this is the endpoint that would turn a quiz into a worksheet with
   * the answers printed on it.
   */
  @RequirePermission("course:edit", "course:create")
  @Get(":quizId/author")
  forAuthor(@Param("quizId") quizId: string): Promise<Quiz> {
    return this.quizzes.forAuthor(quizId);
  }

  @Get(":quizId/attempts")
  attempts(@Param("quizId") quizId: string): Promise<QuizAttempt[]> {
    return this.quizzes.attempts(quizId);
  }

  @Post(":quizId/attempts")
  @HttpCode(HttpStatus.CREATED)
  start(@Param("quizId") quizId: string): Promise<QuizAttempt> {
    return this.quizzes.start(quizId);
  }

  /** One answer marked as you go, for a quiz that gives instant feedback. */
  @Post(":quizId/check")
  @HttpCode(HttpStatus.OK)
  checkAnswer(
    @Param("quizId") quizId: string,
    @Body(zodBody(CheckAnswerSchema)) body: CheckAnswer,
  ): Promise<QuestionResult> {
    return this.quizzes.checkAnswer(quizId, body.attemptId, body.answer);
  }
}
