import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import {
  SubmitSurveyRequestSchema,
  type SubmitSurveyRequest,
  type SurveyResults,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody } from "../common/zod.pipe.js";
import { SurveysService } from "./surveys.service.js";

@Controller({ path: "surveys", version: "1" })
export class SurveysController {
  constructor(private readonly surveys: SurveysService) {}

  /** A learner's answers. Completes the lesson. */
  @Post("responses")
  @HttpCode(HttpStatus.NO_CONTENT)
  submit(
    @Body(zodBody(SubmitSurveyRequestSchema)) body: SubmitSurveyRequest,
  ): Promise<void> {
    return this.surveys.submit(body);
  }

  /** The totals, for whoever runs the course. */
  @RequirePermission("course:edit", "report:view")
  @Get(":unitId/results")
  results(@Param("unitId") unitId: string): Promise<SurveyResults> {
    return this.surveys.results(unitId);
  }
}
