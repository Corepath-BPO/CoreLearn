import { Module } from "@nestjs/common";

import { EnrollmentsModule } from "../enrollments/enrollments.module.js";
import { GamificationModule } from "../gamification/gamification.module.js";
import { MeController } from "./me.controller.js";
import { MeService } from "./me.service.js";

@Module({
  imports: [EnrollmentsModule, GamificationModule],
  controllers: [MeController],
  providers: [MeService],
})
export class MeModule {}
