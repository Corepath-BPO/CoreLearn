import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type INestApplication } from "@nestjs/common";
import { createOwnerClient, type PrismaClient } from "@corelearn/database";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { createTestApp } from "../test/app-fixture.js";
import { QUEUES } from "./job-queue.js";

/**
 * With jobs on, the API registers a schedule for each recurring queue.
 *
 * Every other test runs with JOBS_ENABLED=false (vitest.config.ts), so
 * nothing else would notice a schedule that stopped being registered, and
 * reminders would quietly stop going out in production. pg-boss keeps its
 * schedules in `pgboss.schedule`, which is what this reads.
 */

let app: INestApplication | undefined;
let owner: PrismaClient | undefined;
let before: string | undefined;

beforeAll(async () => {
  before = process.env.JOBS_ENABLED;
  process.env.JOBS_ENABLED = "true";
  owner = createOwnerClient({ connectionString: process.env.DATABASE_URL ?? "" });
  app = await createTestApp();
});

afterAll(async () => {
  await app?.close();
  // Leave no schedule behind for the next run, or for a developer's own API.
  if (owner) await owner.$executeRaw`DELETE FROM pgboss.schedule`;
  await owner?.$disconnect();
  if (before === undefined) delete process.env.JOBS_ENABLED;
  else process.env.JOBS_ENABLED = before;
});

describe("the job queue", () => {
  it("schedules each recurring queue, on the configured cron and time zone", async () => {
    const env = app!.get<Env>(ENV);
    expect(env.JOBS_ENABLED).toBe(true);

    const rows = await owner!.$queryRaw<
      { name: string; cron: string; timezone: string }[]
    >`
      SELECT name, cron, timezone FROM pgboss.schedule ORDER BY name`;

    expect(rows).toEqual(
      [
        {
          name: QUEUES.filesSweep,
          cron: env.REMINDERS_CRON,
          timezone: env.JOBS_TIMEZONE,
        },
        { name: QUEUES.daily, cron: env.REMINDERS_CRON, timezone: env.JOBS_TIMEZONE },
        {
          name: QUEUES.weekly,
          cron: env.WEEKLY_SUMMARY_CRON,
          timezone: env.JOBS_TIMEZONE,
        },
      ].sort((a, b) => a.name.localeCompare(b.name)),
    );
  });
});
