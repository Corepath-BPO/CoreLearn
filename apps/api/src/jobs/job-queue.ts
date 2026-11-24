import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from "@nestjs/common";
import { PgBoss, fromPrisma, type Job } from "pg-boss";
import { type Prisma } from "@corelearn/database";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";

/**
 * The job queue: pg-boss, in this database, as the application role.
 *
 * Postgres-backed so the API needs nothing it does not already have, and so
 * a job can be written in the same transaction as the row it is about —
 * `fromPrisma(tx)` makes the enqueue part of the caller's transaction, so an
 * invitation and the email that sends it commit or roll back together.
 *
 * pg-boss installs its own tables into the `pgboss` schema the migration
 * created and granted (DECISIONS 183). `createSchema: false` because the
 * application role may create *in* that schema but not schemas themselves.
 *
 * Off when JOBS_ENABLED is false — the tests — in which case nothing is
 * started, `enqueue` records nothing, and tests send what is queued by calling
 * the delivery service directly, so an assertion never races a worker.
 */

export const QUEUES = {
  /** One email, by delivery id. */
  deliver: "email-deliver",
  /** Due soon, overdue, expiring certificates; and marking overdue as overdue. */
  daily: "reminders-daily",
  /** The weekly summary. */
  weekly: "summary-weekly",
  /** Deleting uploads nothing refers to. On the daily schedule. */
  filesSweep: "files-sweep",
} as const;

export type DeliverJob = { tenantId: string; deliveryId: string };

@Injectable()
export class JobQueue implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(JobQueue.name);
  private boss: PgBoss | null = null;

  constructor(@Inject(ENV) private readonly env: Env) {}

  get running(): boolean {
    return this.boss !== null;
  }

  async onModuleInit(): Promise<void> {
    if (!this.env.JOBS_ENABLED) return;

    const boss = new PgBoss({
      connectionString: this.env.APP_DATABASE_URL,
      schema: "pgboss",
      createSchema: false,
      application_name: "corelearn-api:jobs",
      // The API's own pool is the busy one; jobs need a handful.
      max: 4,
    });

    // pg-boss reports background failures as events. Unhandled, an 'error'
    // event on an EventEmitter throws and takes the process down with it.
    boss.on("error", (error) => {
      this.logger.error(`Job queue: ${error.message}`, error.stack);
    });

    await boss.start();

    await boss.createQueue(QUEUES.deliver, {
      // An email that cannot be sent in half an hour of backing off is not
      // going to be sent by trying harder; it is marked failed instead.
      retryLimit: 6,
      retryDelay: 30,
      retryBackoff: true,
      retryDelayMax: 600,
      expireInSeconds: 120,
    });
    await boss.createQueue(QUEUES.daily, {
      retryLimit: 2,
      retryDelay: 300,
      expireInSeconds: 1800,
    });
    await boss.createQueue(QUEUES.weekly, {
      retryLimit: 2,
      retryDelay: 300,
      expireInSeconds: 1800,
    });
    await boss.createQueue(QUEUES.filesSweep, {
      retryLimit: 2,
      retryDelay: 300,
      expireInSeconds: 1800,
    });

    this.boss = boss;
    this.logger.log("Job queue started");
  }

  async onApplicationShutdown(): Promise<void> {
    // Graceful, so a worker half way through an email finishes it rather than
    // leaving a job active until it expires and runs again.
    await this.boss?.stop({ graceful: true, timeout: 10_000 });
    this.boss = null;
  }

  /**
   * Queue one delivery, in the caller's transaction.
   *
   * The job becomes visible when the transaction commits, and disappears with
   * it if it rolls back. `singletonKey` makes a second enqueue of the same
   * delivery — a sweep finding it still queued — a no-op.
   */
  async enqueueDelivery(tx: Prisma.TransactionClient, job: DeliverJob): Promise<void> {
    if (!this.boss) return;
    await this.boss.send(QUEUES.deliver, job, {
      db: fromPrisma(tx),
      singletonKey: job.deliveryId,
    });
  }

  /** The same, outside any transaction: the sweep that re-queues stragglers. */
  async requeueDelivery(job: DeliverJob): Promise<void> {
    if (!this.boss) return;
    await this.boss.send(QUEUES.deliver, job, { singletonKey: job.deliveryId });
  }

  async work<T extends object>(
    queue: (typeof QUEUES)[keyof typeof QUEUES],
    handler: (job: Job<T>) => Promise<void>,
  ): Promise<void> {
    if (!this.boss) return;
    // One at a time per queue per process. Emails are not urgent enough to
    // need more, and Graph throttles a mailbox that sends in bursts.
    await this.boss.work<T>(queue, async ([job]) => {
      if (job) await handler(job);
    });
  }

  async schedule(
    queue: (typeof QUEUES)[keyof typeof QUEUES],
    cron: string,
    tz: string,
  ): Promise<void> {
    if (!this.boss) return;
    // Fires once across every running instance, not once per instance.
    await this.boss.schedule(queue, cron, {}, { tz });
  }
}
