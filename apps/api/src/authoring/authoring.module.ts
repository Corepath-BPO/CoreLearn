import { Module } from "@nestjs/common";

import { EnrollmentsModule } from "../enrollments/enrollments.module.js";
import { AuthoringController } from "./authoring.controller.js";
import { AuthoringService } from "./authoring.service.js";
import { CourseRecalc } from "./course-recalc.service.js";
import { CourseImportService } from "./import/course-import.service.js";
import { LessonImportService } from "./import/lesson-import.service.js";

@Module({
  // Publishing can enrol people in the same step. DECISIONS 302.
  imports: [EnrollmentsModule],
  controllers: [AuthoringController],
  providers: [AuthoringService, CourseRecalc, CourseImportService, LessonImportService],
  // Exported because the courses controller hosts the course-level mutations,
  // so that /courses stays one resource rather than splitting across two
  // prefixes for the sake of module boundaries.
  exports: [AuthoringService, CourseRecalc, CourseImportService],
})
export class AuthoringModule {}
