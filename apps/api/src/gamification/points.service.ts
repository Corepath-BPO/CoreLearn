import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import { LevelSchema, type Level } from "@corelearn/contracts";

/**
 * Points, and the level ladder they climb.
 *
 * The amounts come from the phase 1 seed, so the numbers on screen are the
 * ones every achievements screenshot was reviewed against — a learner who had
 * 150 points for finishing a course does not suddenly have 200 because the
 * API chose its own scale.
 *
 * Awarding happens inside the caller's transaction. Points for finishing a
 * course and the enrolment that records finishing it commit together, or
 * neither does; a crash between them would leave somebody with points for
 * something the system does not believe they did.
 */

export const POINTS = {
  UNIT_COMPLETED: 20,
  COURSE_COMPLETED: 150,
  QUIZ_PASSED: 40,
  /** On top of QUIZ_PASSED, not instead of it. */
  PERFECT_QUIZ: 60,
  STREAK_EXTENDED: 30,
  BADGE_EARNED: 50,
  ASSIGNMENT_GRADED: 30,
} as const;

export type PointsReason = keyof typeof POINTS;

@Injectable()
export class PointsService {
  async award(
    tx: Prisma.TransactionClient,
    input: {
      userId: string;
      tenantId: string;
      reason: PointsReason;
      /** Shown in the activity list, so it names the thing that earned it. */
      description: string;
      /** Overrides the table, for awards that scale with what was done. */
      amount?: number;
    },
  ): Promise<number> {
    const amount = input.amount ?? POINTS[input.reason];

    await tx.pointsEvent.create({
      data: {
        userId: input.userId,
        tenantId: input.tenantId,
        amount,
        reason: input.reason,
        description: input.description,
      },
    });

    return amount;
  }

  /** Somebody's running total. */
  async total(tx: Prisma.TransactionClient, userId: string): Promise<number> {
    const result = await tx.pointsEvent.aggregate({
      where: { userId },
      _sum: { amount: true },
    });

    return result._sum.amount ?? 0;
  }

  /**
   * Where a score sits on the ladder, and what is next.
   *
   * The ladder is a table rather than a constant because it is the same for
   * every organisation and somebody will eventually want to edit it — but it
   * is read here rather than cached, because it is eight rows.
   */
  async level(
    tx: Prisma.TransactionClient,
    points: number,
  ): Promise<{ level: Level; nextLevel: Level | null }> {
    const ladder = await tx.level.findMany({ orderBy: { pointsRequired: "asc" } });

    const reached = ladder.filter((step) => step.pointsRequired <= points);
    const current = reached.at(-1) ?? ladder[0];

    if (!current) {
      throw new Error(
        "The level ladder is empty. It is seeded from SEED_LEVELS — run `pnpm db:seed`.",
      );
    }

    const next = ladder.find((step) => step.pointsRequired > points) ?? null;

    return {
      level: LevelSchema.parse(current),
      // Null at the top of the ladder, which the achievements screen draws as
      // "you have reached the highest level" rather than an empty progress bar.
      nextLevel: next === null ? null : LevelSchema.parse(next),
    };
  }
}
