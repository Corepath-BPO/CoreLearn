import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  BadgeSchema,
  GamificationSummarySchema,
  LeaderboardSchema,
  LevelSchema,
  PointsEventSchema,
  type Badge,
  type GamificationSummary,
  type Leaderboard,
  type LeaderboardPeriod,
  type LeaderboardScope,
  type Level,
  type SaveBadgeRequest,
} from "@corelearn/contracts";

import { notFound } from "../common/api-error.js";
import { USER_SUMMARY_SELECT, iso, toUserSummary } from "../common/mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import { ActivityService } from "./activity.service.js";
import { PointsService } from "./points.service.js";

const DAY_MS = 86_400_000;

@Injectable()
export class GamificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly points: PointsService,
    private readonly activity: ActivityService,
  ) {}

  /** Everything the achievements screen needs, in one response. */
  async summary(): Promise<GamificationSummary> {
    const session = this.context.requireSession();

    const tenant = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: session.tenantId },
      select: { weeklyGoalMinutes: true },
    });

    const [core, streak] = await Promise.all([
      this.prisma.transaction(async (tx) => {
        const total = await this.points.total(tx, session.userId);
        const ladder = await this.points.level(tx, total);

        /*
         * Every badge the organisation defines, not only the ones earned —
         * the screen shows locked badges with their criteria as the goal,
         * which is most of why the criteria are written for the learner.
         */
        const badges = await tx.badge.findMany({
          orderBy: { name: "asc" },
          select: {
            id: true,
            tenantId: true,
            name: true,
            description: true,
            iconKey: true,
            criteria: true,
            earned: {
              where: { userId: session.userId },
              select: { earnedAt: true },
            },
          },
        });

        const recent = await tx.pointsEvent.findMany({
          where: { userId: session.userId },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            userId: true,
            amount: true,
            reason: true,
            description: true,
            createdAt: true,
          },
        });

        return { total, ladder, badges, recent };
      }),
      this.activity.streak(session.userId, tenant.weeklyGoalMinutes),
    ]);

    return GamificationSummarySchema.parse({
      points: core.total,
      level: core.ladder.level,
      nextLevel: core.ladder.nextLevel,
      streak,
      badges: core.badges.map((badge) => ({
        badge: toBadge(badge),
        // Null for a badge not yet earned, which is what makes it render
        // locked rather than being left out.
        earnedAt: badge.earned[0] ? iso(badge.earned[0].earnedAt) : null,
      })),
      recentEvents: core.recent.map((event) =>
        PointsEventSchema.parse({
          id: event.id,
          userId: event.userId,
          amount: event.amount,
          reason: event.reason,
          description: event.description,
          createdAt: iso(event.createdAt),
        }),
      ),
    });
  }

  /**
   * The board, over a period and a scope.
   *
   * Opting out is honoured on both sides: somebody who has opted out does not
   * appear in anybody's ranking, and does not get a rank of their own. The
   * board still renders for them — seeing how colleagues are doing is not the
   * same as being on display.
   */
  async leaderboard(
    scope: LeaderboardScope,
    period: LeaderboardPeriod,
  ): Promise<Leaderboard> {
    const session = this.context.requireSession();

    const viewer = await this.prisma.scoped.user.findUniqueOrThrow({
      where: { id: session.userId },
      select: {
        leaderboardOptIn: true,
        groupMemberships: { select: { groupId: true } },
      },
    });

    const groupIds = viewer.groupMemberships.map((row) => row.groupId);

    const where: Prisma.PointsEventWhereInput = {
      ...periodFilter(period),
      user: {
        leaderboardOptIn: true,
        status: "ACTIVE",
        ...(scope === "GROUP"
          ? { groupMemberships: { some: { groupId: { in: groupIds } } } }
          : {}),
      },
    };

    const totals = await this.prisma.scoped.pointsEvent.groupBy({
      by: ["userId"],
      where,
      _sum: { amount: true },
      orderBy: { _sum: { amount: "desc" } },
      take: 50,
    });

    const users = await this.prisma.scoped.user.findMany({
      where: { id: { in: totals.map((row) => row.userId) } },
      select: USER_SUMMARY_SELECT,
    });

    const byId = new Map(users.map((user) => [user.id, user]));

    const entries = totals
      .map((row, index) => {
        const user = byId.get(row.userId);
        if (!user) return null;

        return {
          rank: index + 1,
          user: toUserSummary(user),
          points: row._sum.amount ?? 0,
          isViewer: row.userId === session.userId,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    const viewerEntry = entries.find((entry) => entry.isViewer);

    return LeaderboardSchema.parse({
      scope,
      period,
      entries,
      viewerRank: viewer.leaderboardOptIn ? (viewerEntry?.rank ?? null) : null,
      viewerOptedIn: viewer.leaderboardOptIn,
    });
  }

  async badges(): Promise<Badge[]> {
    const rows = await this.prisma.scoped.badge.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        tenantId: true,
        name: true,
        description: true,
        iconKey: true,
        criteria: true,
      },
    });

    return rows.map(toBadge);
  }

  async saveBadge(input: SaveBadgeRequest): Promise<Badge> {
    const tenantId = this.context.tenantId();

    const data = {
      name: input.name,
      description: input.description,
      iconKey: input.iconKey,
      criteria: input.criteria,
    };

    const row = input.badgeId
      ? await this.prisma.scoped.badge.update({
          where: { id: input.badgeId },
          data,
          select: BADGE_SELECT,
        })
      : await this.prisma.scoped.badge.create({
          data: { ...data, tenantId },
          select: BADGE_SELECT,
        });

    return toBadge(row);
  }

  async removeBadge(badgeId: string): Promise<void> {
    const deleted = await this.prisma.scoped.badge.deleteMany({ where: { id: badgeId } });

    // deleteMany rather than delete, so a badge from another tenant is "not
    // found" instead of a foreign-key error that confirms it exists.
    if (deleted.count === 0) throw notFound("That badge");
  }

  async levels(): Promise<Level[]> {
    const rows = await this.prisma.transaction(async (tx) =>
      tx.level.findMany({ orderBy: { number: "asc" } }),
    );

    return rows.map((row) => LevelSchema.parse(row));
  }
}

const BADGE_SELECT = {
  id: true,
  tenantId: true,
  name: true,
  description: true,
  iconKey: true,
  criteria: true,
} as const;

function toBadge(row: {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  iconKey: Badge["iconKey"];
  criteria: string;
}): Badge {
  return BadgeSchema.parse({
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    description: row.description,
    iconKey: row.iconKey,
    criteria: row.criteria,
  });
}

/**
 * "This week" is the last seven days rather than since Monday.
 *
 * A board that resets at midnight on Sunday is empty every Monday morning,
 * which is when people look at it.
 */
function periodFilter(period: LeaderboardPeriod): Prisma.PointsEventWhereInput {
  switch (period) {
    case "WEEK":
      return { createdAt: { gte: new Date(Date.now() - 7 * DAY_MS) } };
    case "MONTH":
      return { createdAt: { gte: new Date(Date.now() - 30 * DAY_MS) } };
    case "ALL_TIME":
      return {};
  }
}
