import { Module } from "@nestjs/common";

import { AuthoringModule } from "../authoring/authoring.module.js";

import { CoursesController } from "./courses.controller.js";
import { CoursesService } from "./courses.service.js";

@Module({
  imports: [AuthoringModule],
  controllers: [CoursesController],
  providers: [CoursesService],
  exports: [CoursesService],
})
export class CoursesModule {}
