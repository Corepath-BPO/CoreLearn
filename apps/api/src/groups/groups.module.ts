import { Module } from "@nestjs/common";

import { EnrollmentsModule } from "../enrollments/enrollments.module.js";
import { GroupsController } from "./groups.controller.js";
import { GroupsService } from "./groups.service.js";

@Module({
  // Joining a group, or a group gaining a course, enrols people. DECISIONS 234.
  imports: [EnrollmentsModule],
  controllers: [GroupsController],
  providers: [GroupsService],
})
export class GroupsModule {}
