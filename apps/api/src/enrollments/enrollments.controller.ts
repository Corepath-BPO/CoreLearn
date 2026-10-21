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
  EnrolRequestSchema,
  EnrollmentListParamsSchema,
  type EnrolPreview,
  type EnrolRequest,
  type EnrolledCourse,
  type Enrollment,
  type EnrollmentListParams,
  type Paginated,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { EnrollmentsService } from "./enrollments.service.js";

const EnrollmentListQuerySchema = EnrollmentListParamsSchema.extend({
  limit: z.coerce.number().int().positive().max(100).optional(),
});

@Controller({ path: "enrollments", version: "1" })
export class EnrollmentsController {
  constructor(private readonly enrollments: EnrollmentsService) {}

  /** Every enrolment in the organisation — an administrative view. */
  @RequirePermission("enrollment:manage", "report:view")
  @Get()
  list(
    @Query(zodQuery(EnrollmentListQuerySchema)) params: EnrollmentListParams,
  ): Promise<Paginated<Enrollment>> {
    return this.enrollments.list(params);
  }

  /**
   * The viewer's own enrolment on one course. No permission: this is about
   * the person asking, and a learner is entitled to know whether they are
   * enrolled.
   */
  @Get("course/:courseSlug")
  forCourse(@Param("courseSlug") courseSlug: string): Promise<EnrolledCourse | null> {
    return this.enrollments.forCourse(courseSlug);
  }

  /** A learner joining a course from the catalogue. */
  @Post("self/:courseId")
  @HttpCode(HttpStatus.OK)
  selfEnrol(@Param("courseId") courseId: string): Promise<EnrolledCourse> {
    return this.enrollments.selfEnrol(courseId);
  }

  @RequirePermission("enrollment:manage")
  @Post("preview")
  @HttpCode(HttpStatus.OK)
  preview(@Body(zodBody(EnrolRequestSchema)) body: EnrolRequest): Promise<EnrolPreview> {
    return this.enrollments.preview(body);
  }

  @RequirePermission("enrollment:manage")
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body(zodBody(EnrolRequestSchema)) body: EnrolRequest,
  ): Promise<{ created: number }> {
    return this.enrollments.create(body);
  }

  @RequirePermission("enrollment:manage")
  @Post(":enrollmentId/reset")
  @HttpCode(HttpStatus.OK)
  resetProgress(@Param("enrollmentId") enrollmentId: string): Promise<Enrollment> {
    return this.enrollments.resetProgress(enrollmentId);
  }
}
