import { Global, Module } from "@nestjs/common";

import { PointsService } from "../gamification/points.service.js";
import { CourseFinish } from "./course-finish.service.js";
import { ProgressController } from "./progress.controller.js";
import { ProgressService } from "./progress.service.js";
import { EnrollmentRollup } from "./rollup.service.js";

/**
 * Global, because the rollup is not optional.
 *
 * Every module that writes something a learner did — progress, quizzes,
 * enrolment — has to recompute the enrolment underneath it, and a rollup that
 * some module forgot to import is an enrolment whose totals quietly stop being
 * true. Making it reachable everywhere removes the chance to forget.
 */
@Global()
@Module({
  controllers: [ProgressController],
  providers: [ProgressService, EnrollmentRollup, CourseFinish, PointsService],
  exports: [EnrollmentRollup, CourseFinish, PointsService],
})
export class ProgressModule {}
