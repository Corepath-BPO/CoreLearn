import { Injectable, Logger } from "@nestjs/common";

import {
  expiringCertificate,
  renewedCertificateIds,
} from "../certificates/live-certificate.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import { DeliveryService } from "./delivery.service.js";
import { isoDay, isoWeek } from "./links.js";
import { NotifyService } from "./notify.service.js";

const DAY_MS = 86_400_000;

/**
 * The scheduled jobs: once a day, and once a week.
 *
 * Both visit every organisation in turn, each in its own tenant context and
 * its own transaction, so one organisation's bad data cannot stop the rest
 * being reminded. Both are safe to run twice: every reminder goes through a
 * delivery row with a dedupe key, and a key already written is skipped. That
 * matters, because pg-boss retries a failed run and a deploy can overlap one.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly notify: NotifyService,
    private readonly deliveries: DeliveryService,
  ) {}

  async runDaily(now = new Date()): Promise<void> {
    await this.forEachTenant("daily reminders", () => this.dailyForTenant(now));
  }

  async runWeekly(now = new Date()): Promise<void> {
    await this.forEachTenant("weekly summaries", () => this.weeklyForTenant(now));
  }

  /**
   * One organisation's daily pass. Public so the tests can run it inside a
   * tenant context of their choosing without the scheduler.
   */
  async dailyForTenant(now: Date): Promise<void> {
    // The organisation's own window for "due soon", set under Settings.
    const { dueSoonDays } = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: this.context.tenantId() },
      select: { dueSoonDays: true },
    });
    const dueSoonUntil = new Date(now.getTime() + dueSoonDays * DAY_MS);
    const week = isoWeek(now);

    await this.prisma.transaction(
      async (tx) => {
        /*
         * First, make the stored status true.
         *
         * OVERDUE was only ever computed when somebody made progress: the
         * rollup runs on activity. An enrolment whose due date passed with no
         * activity at all — exactly the one that needs chasing — stayed "in
         * progress" in the database, and the dashboard's overdue count could
         * not see it. Now the date passing is enough.
         */
        await tx.enrollment.updateMany({
          where: { dueAt: { lt: now }, status: { in: ["NOT_STARTED", "IN_PROGRESS"] } },
          data: { status: "OVERDUE" },
        });

        const active = { status: "ACTIVE" as const };

        // Overdue: at most once a week per enrolment, for as long as it lasts.
        const overdue = await tx.enrollment.findMany({
          where: {
            status: "OVERDUE",
            user: active,
            course: { status: { not: "ARCHIVED" } },
          },
          select: { id: true, userId: true },
        });
        for (const enrollment of overdue) {
          await this.notify.notify(tx, {
            userId: enrollment.userId,
            type: "OVERDUE",
            kind: "OVERDUE",
            preference: "notifyOverdue",
            dedupeKey: `overdue:${enrollment.id}:${week}`,
            subjectId: enrollment.id,
          });
        }

        // Due soon: once per enrolment per due date — moving the date earns
        // another reminder, which is the point of moving it.
        const dueSoon = await tx.enrollment.findMany({
          where: {
            status: { in: ["NOT_STARTED", "IN_PROGRESS"] },
            dueAt: { gte: now, lte: dueSoonUntil },
            user: active,
            course: { status: { not: "ARCHIVED" } },
          },
          select: { id: true, userId: true, dueAt: true },
        });
        for (const enrollment of dueSoon) {
          if (!enrollment.dueAt) continue;
          await this.notify.notify(tx, {
            userId: enrollment.userId,
            type: "DUE_SOON",
            kind: "DUE_SOON",
            preference: "notifyDueSoon",
            dedupeKey: `due-soon:${enrollment.id}:${isoDay(enrollment.dueAt)}`,
            subjectId: enrollment.id,
          });
        }

        /*
         * Certificates about to lapse, inside the organisation's own window.
         *
         * Governed by "due soon": renewing a certificate is something coming
         * due, and a separate preference for it would be a sixth switch for a
         * reminder most people get once a year. Shown in-app as DUE_SOON for
         * the same reason (DECISIONS 185). Not one already renewed (325).
         */
        const { certificateExpiryRemindersDays } = await tx.tenant.findUniqueOrThrow({
          where: { id: this.context.tenantId() },
          select: { certificateExpiryRemindersDays: true },
        });
        const expiring = await tx.certificate.findMany({
          where: {
            ...expiringCertificate(now, certificateExpiryRemindersDays),
            id: {
              notIn: await renewedCertificateIds(tx, now, certificateExpiryRemindersDays),
            },
            user: active,
          },
          select: { id: true, userId: true, expiresAt: true },
        });
        for (const certificate of expiring) {
          if (!certificate.expiresAt) continue;
          await this.notify.notify(tx, {
            userId: certificate.userId,
            type: "DUE_SOON",
            kind: "CERTIFICATE_EXPIRING",
            preference: "notifyDueSoon",
            dedupeKey: `certificate-expiring:${certificate.id}:${isoDay(certificate.expiresAt)}`,
            subjectId: certificate.id,
          });
        }
      },
      // A large organisation's first run has a backlog to work through.
      { timeoutMs: 120_000 },
    );

    // Anything still queued an hour on has lost its job somehow.
    await this.deliveries.requeueStragglers(new Date(now.getTime() - 60 * 60_000));
  }

  async weeklyForTenant(now: Date): Promise<void> {
    const week = isoWeek(now);

    // Switched off for the whole organisation, whatever each person chose.
    const { weeklySummaryEnabled } = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: this.context.tenantId() },
      select: { weeklySummaryEnabled: true },
    });
    if (!weeklySummaryEnabled) return;

    await this.prisma.transaction(
      async (tx) => {
        const people = await tx.user.findMany({
          where: { status: "ACTIVE", notifyWeeklySummary: true },
          select: { id: true },
        });

        // Email only: a summary of last week has nothing to click through to
        // that the home screen does not already show. Whether there is
        // anything worth saying is decided when it is sent.
        for (const person of people) {
          await this.deliveries.record(tx, {
            userId: person.id,
            kind: "WEEKLY_SUMMARY",
            dedupeKey: `weekly:${person.id}:${week}`,
            subjectId: person.id,
            wanted: true,
          });
        }
      },
      { timeoutMs: 120_000 },
    );
  }

  private async forEachTenant(job: string, work: () => Promise<void>): Promise<void> {
    const tenants = await this.prisma.listTenants();
    const failed: string[] = [];

    for (const tenant of tenants) {
      try {
        await this.context.run({ tenant, session: null }, work);
      } catch (error) {
        failed.push(tenant.slug);
        this.logger.error(
          `${job} failed for ${tenant.slug}: ${String(error)}`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    // Failing the run makes pg-boss retry it; the dedupe keys make the retry
    // cost nothing for the organisations that already succeeded.
    if (failed.length > 0) {
      throw new Error(`${job} failed for ${failed.join(", ")}`);
    }
  }
}
