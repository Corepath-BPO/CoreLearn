import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import {
  LeaderboardPeriodSchema,
  LeaderboardScopeSchema,
  SaveBadgeRequestSchema,
  type Badge,
  type GamificationSummary,
  type Leaderboard,
  type Level,
  type SaveBadgeRequest,
} from "@corelearn/contracts";
import { z } from "zod";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { GamificationService } from "./gamification.service.js";

const LeaderboardQuerySchema = z.object({
  scope: LeaderboardScopeSchema.default("ORGANIZATION"),
  period: LeaderboardPeriodSchema.default("WEEK"),
});
type LeaderboardQuery = z.infer<typeof LeaderboardQuerySchema>;

@Controller({ path: "gamification", version: "1" })
export class GamificationController {
  constructor(private readonly gamification: GamificationService) {}

  /** The viewer's own achievements. About them, so no permission. */
  @Get("summary")
  summary(): Promise<GamificationSummary> {
    return this.gamification.summary();
  }

  @Get("leaderboard")
  leaderboard(
    @Query(zodQuery(LeaderboardQuerySchema)) query: LeaderboardQuery,
  ): Promise<Leaderboard> {
    return this.gamification.leaderboard(query.scope, query.period);
  }

  /**
   * The badges an organisation defines. Readable by anybody signed in,
   * because the achievements screen shows locked ones with their criteria as
   * the goal — a badge nobody can see is a badge nobody works towards.
   */
  @Get("badges")
  badges(): Promise<Badge[]> {
    return this.gamification.badges();
  }

  @RequirePermission("gamification:manage")
  @Post("badges")
  @HttpCode(HttpStatus.OK)
  saveBadge(
    @Body(zodBody(SaveBadgeRequestSchema)) body: SaveBadgeRequest,
  ): Promise<Badge> {
    return this.gamification.saveBadge(body);
  }

  @RequirePermission("gamification:manage")
  @Delete("badges/:badgeId")
  @HttpCode(HttpStatus.NO_CONTENT)
  removeBadge(@Param("badgeId") badgeId: string): Promise<void> {
    return this.gamification.removeBadge(badgeId);
  }

  /** The level ladder. The same for every organisation. */
  @Get("levels")
  levels(): Promise<Level[]> {
    return this.gamification.levels();
  }
}
