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
  GradeSubmissionRequestSchema,
  GradingQueueParamsSchema,
  SubmitAssignmentRequestSchema,
  type Assignment,
  type GradeSubmissionRequest,
  type GradingQueueItem,
  type GradingQueueParams,
  type Paginated,
  type Submission,
  type SubmitAssignmentRequest,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { AssignmentsService } from "./assignments.service.js";

const GradingQueueQuerySchema = GradingQueueParamsSchema.extend({
  limit: z.coerce.number().int().positive().max(100).optional(),
});

@Controller({ path: "assignments", version: "1" })
export class AssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  /*
   * The fixed segments are declared before `:assignmentId`, so a GET to
   * /assignments/grading-queue is not read as an assignment with that id.
   */

  @RequirePermission("submission:grade")
  @Get("grading-queue")
  gradingQueue(
    @Query(zodQuery(GradingQueueQuerySchema)) params: GradingQueueParams,
  ): Promise<Paginated<GradingQueueItem>> {
    return this.assignments.gradingQueue(params);
  }

  @RequirePermission("submission:grade")
  @Post("grade")
  @HttpCode(HttpStatus.OK)
  grade(
    @Body(zodBody(GradeSubmissionRequestSchema)) body: GradeSubmissionRequest,
  ): Promise<Submission> {
    return this.assignments.grade(body);
  }

  /** Handing work in. About the person doing it, so no permission. */
  @Post("submit")
  @HttpCode(HttpStatus.OK)
  submit(
    @Body(zodBody(SubmitAssignmentRequestSchema)) body: SubmitAssignmentRequest,
  ): Promise<Submission> {
    return this.assignments.submit(body);
  }

  @Get(":assignmentId")
  get(@Param("assignmentId") assignmentId: string): Promise<Assignment> {
    return this.assignments.get(assignmentId);
  }

  /** Null when nothing has been sent in yet, which is how the form appears. */
  @Get(":assignmentId/submission")
  mySubmission(@Param("assignmentId") assignmentId: string): Promise<Submission | null> {
    return this.assignments.mySubmission(assignmentId);
  }
}
