import { Module } from "@nestjs/common";

import { EnrollmentsModule } from "../enrollments/enrollments.module.js";
import { UsersController } from "./users.controller.js";
import { UsersService } from "./users.service.js";

@Module({
  // For the enrolment list on the user detail screen, hydrated in batch
  // rather than a query per row.
  imports: [EnrollmentsModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
