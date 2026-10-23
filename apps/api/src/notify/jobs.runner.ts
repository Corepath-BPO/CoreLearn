import { Inject, Injectable, type OnApplicationBootstrap } from "@nestjs/common";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { JobQueue, QUEUES, type DeliverJob } from "../jobs/job-queue.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import { DeliveryService } from "./delivery.service.js";
import { RemindersService } from "./reminders.service.js";

/** Matches the email queue's retryLimit in job-queue.ts. */
const DELIVER_RETRY_LIMIT = 6;

/**
 * What runs on the queue, wired up once the app has started.
 *
 * Bootstrap rather than module init, so every service it hands work to is
 * constructed first. A no-op when the queue is not running — the tests.
 */
@Injectable()
export class JobsRunner implements OnApplicationBootstrap {
  constructor(
    private readonly jobs: JobQueue,
    private readonly deliveries: DeliveryService,
    private readonly reminders: RemindersService,
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.jobs.running) return;

    await this.jobs.work<DeliverJob>(QUEUES.deliver, async (job) => {
      /*
       * A job carries a tenant id and nothing else about the tenant, so the
       * context is opened from the list the scheduler uses. A tenant deleted
       * since is not an error: its deliveries went with it, by cascade.
       */
      const tenant = (await this.prisma.listTenants()).find(
        (t) => t.id === job.data.tenantId,
      );
      if (!tenant) return;

      await this.context.run({ tenant, session: null }, () =>
        this.deliveries.deliver(job.data.deliveryId, {
          lastAttempt: job.retryCount >= DELIVER_RETRY_LIMIT,
        }),
      );
    });

    await this.jobs.work(QUEUES.daily, () => this.reminders.runDaily());
    await this.jobs.work(QUEUES.weekly, () => this.reminders.runWeekly());

    await this.jobs.schedule(
      QUEUES.daily,
      this.env.REMINDERS_CRON,
      this.env.JOBS_TIMEZONE,
    );
    await this.jobs.schedule(
      QUEUES.weekly,
      this.env.WEEKLY_SUMMARY_CRON,
      this.env.JOBS_TIMEZONE,
    );
  }
}
