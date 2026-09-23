import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import {
  RecordProgressRequestSchema,
  type CourseCompletion,
  type Enrollment,
  type PlayerUnit,
  type RecordProgressRequest,
} from "@corelearn/contracts";

import { zodBody } from "../common/zod.pipe.js";
import { ProgressService } from "./progress.service.js";

/**
 * No permissions on any of these.
 *
 * Progress belongs to the person making it. The service checks that the
 * enrolment being written to is the caller's own, which is a different
 * question from "may this role do this" — an administrator has no business
 * marking somebody else's lesson complete either.
 */
@Controller({ path: "progress", version: "1" })
export class ProgressController {
  constructor(private readonly progress: ProgressService) {}

  @Get("course/:courseSlug/unit/:unitId")
  unit(
    @Param("courseSlug") courseSlug: string,
    @Param("unitId") unitId: string,
  ): Promise<PlayerUnit> {
    return this.progress.unit(courseSlug, unitId);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  record(
    @Body(zodBody(RecordProgressRequestSchema)) body: RecordProgressRequest,
  ): Promise<Enrollment> {
    return this.progress.record(body);
  }

  /** The same write, reporting whether it finished the course. */
  @Post("complete")
  @HttpCode(HttpStatus.OK)
  completeUnit(
    @Body(zodBody(RecordProgressRequestSchema)) body: RecordProgressRequest,
  ): Promise<{ enrollment: Enrollment; completion: CourseCompletion | null }> {
    return this.progress.completeUnit(body);
  }
}
