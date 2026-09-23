import { Injectable } from "@nestjs/common";
import { type Streak, type WeekState, type WeeklyGoal } from "@corelearn/contracts";

import { PrismaService } from "../prisma/prisma.service.js";

/**
 * Weekly learning activity, and the streak derived from it.
 *
 * Phase 1's mock invented both. The streak came from a hash of the user id
 * (`2 + (seed % 7)` weeks, with a fixed eight-week history), and "minutes done
 * this week" was the number of points events in the last seven days times
 * fifteen. Neither had anything to do with what the learner had actually done;
 * they existed so the ribbon and the goal ring had something to draw.
 *
 * These are derived from unit completions instead: a week's minutes are the
 * estimates on the units finished in it, and the streak is the run of
 * consecutive weeks that met the organisation's goal. That means the numbers
 * change when somebody learns something, which is the entire point of showing
 * them.
 */

/** Weeks shown in the ribbon: six past, this one, and the one coming. */
const PAST_WEEKS = 6;

type WeekRow = {
  week_start: Date;
  iso_week: number;
  minutes: number;
};

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Minutes completed per week, oldest first.
   *
   * Raw SQL because the question is "group by week", which is a database
   * operation rather than something to do in memory over every progress row a
   * learner has ever created.
   *
   * It runs inside a transaction, which is not optional: the tenant-scoped
   * client does not intercept raw queries, so a raw statement outside a
   * transaction has no `app.tenant_id` and every policy matches nothing. The
   * type forbids the mistake; this is the supported way round it.
   */
  private weeklyMinutes(userId: string, since: Date): Promise<WeekRow[]> {
    return this.prisma.transaction(async (tx) => {
      return tx.$queryRaw<WeekRow[]>`
        SELECT date_trunc('week', up.completed_at)        AS week_start,
               EXTRACT(week FROM up.completed_at)::int    AS iso_week,
               COALESCE(SUM(u.estimated_minutes), 0)::int AS minutes
        FROM unit_progress up
        JOIN units u       ON u.id = up.unit_id
        JOIN enrollments e ON e.id = up.enrollment_id
        WHERE e.user_id = ${userId}
          AND up.status = 'COMPLETED'
          AND up.completed_at IS NOT NULL
          AND up.completed_at >= ${since}
        GROUP BY 1, 2
        ORDER BY 1
      `;
    });
  }

  /** What the goal ring shows: minutes this week against the org's target. */
  async weeklyGoal(userId: string, goalMinutes: number): Promise<WeeklyGoal> {
    const start = startOfWeek(new Date());
    const rows = await this.weeklyMinutes(userId, start);

    return {
      minutesDone: rows[0]?.minutes ?? 0,
      minutesGoal: goalMinutes,
    };
  }

  /**
   * Consecutive weeks meeting the goal, plus the ribbon's history.
   *
   * The current week is deliberately not counted towards the run. It is still
   * in progress, so counting it would show a streak that falls back by one the
   * moment the week turns over — a number that goes down while you are
   * learning is worse than one that waits.
   */
  async streak(userId: string, goalMinutes: number): Promise<Streak> {
    const thisWeek = startOfWeek(new Date());
    const earliest = addWeeks(thisWeek, -(PAST_WEEKS + 1));

    const rows = await this.weeklyMinutes(userId, earliest);

    const minutesByWeek = new Map<number, number>(
      rows.map((row) => [startOfWeek(row.week_start).getTime(), row.minutes]),
    );
    const metGoal = (weekStart: Date) =>
      (minutesByWeek.get(weekStart.getTime()) ?? 0) >= goalMinutes;

    // Count back from the week before this one, stopping at the first miss.
    let weeks = 0;
    for (let back = 1; back <= 520; back += 1) {
      const week = addWeeks(thisWeek, -back);
      if (week < addWeeks(thisWeek, -(PAST_WEEKS + 1))) break;
      if (!metGoal(week)) break;
      weeks += 1;
    }

    const history: { label: string; state: WeekState }[] = [];

    for (let offset = -PAST_WEEKS; offset <= 1; offset += 1) {
      const week = addWeeks(thisWeek, offset);
      const label = `W${String(isoWeek(week))}`;

      let state: WeekState;
      if (offset > 0) state = "upcoming";
      else if (offset === 0) state = "current";
      else state = metGoal(week) ? "met" : "missed";

      history.push({ label, state });
    }

    return {
      weeks,
      /*
       * Always true for now, and no week is ever "frozen".
       *
       * A freeze is a thing a person spends to forgive one missed week, and
       * there is nowhere in the product to spend one yet — no control, no
       * endpoint. Reporting it as available is honest; inventing a week that
       * was frozen would put a state on the ribbon that nothing could have
       * caused. Both states stay in the contract because the feature is real,
       * just not built.
       */
      freezeAvailable: true,
      history,
    };
  }
}

/** Monday, at midnight, matching Postgres's `date_trunc('week', …)`. */
function startOfWeek(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  // getDay() is 0 for Sunday, which ISO counts as the last day of the week.
  const day = copy.getDay();
  const back = day === 0 ? 6 : day - 1;
  copy.setDate(copy.getDate() - back);
  return copy;
}

function addWeeks(date: Date, weeks: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + weeks * 7);
  return copy;
}

/**
 * ISO 8601 week number, for the ribbon's labels.
 *
 * Written out rather than pulled from a library because the API has no date
 * library and this is the only place one would be used. The rule: the week
 * containing the Thursday of the current week is the week that counts, which
 * is what makes weeks spanning a year boundary belong to exactly one year.
 */
function isoWeek(date: Date): number {
  const target = new Date(date.getTime());
  target.setHours(0, 0, 0, 0);
  target.setDate(target.getDate() + 3 - ((target.getDay() + 6) % 7));

  const firstThursday = new Date(target.getFullYear(), 0, 4);
  firstThursday.setDate(
    firstThursday.getDate() + 3 - ((firstThursday.getDay() + 6) % 7),
  );

  const weekMs = 7 * 86_400_000;
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / weekMs);
}
