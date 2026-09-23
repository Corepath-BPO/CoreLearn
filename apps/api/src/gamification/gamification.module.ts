import { Module } from "@nestjs/common";

import { ActivityService } from "./activity.service.js";
import { GamificationController } from "./gamification.controller.js";
import { GamificationService } from "./gamification.service.js";

/**
 * PointsService is not listed here — it is provided by ProgressModule, which
 * is global, because awarding points happens wherever progress is recorded
 * rather than only on this screen.
 */
@Module({
  controllers: [GamificationController],
  providers: [GamificationService, ActivityService],
  exports: [ActivityService],
})
export class GamificationModule {}
