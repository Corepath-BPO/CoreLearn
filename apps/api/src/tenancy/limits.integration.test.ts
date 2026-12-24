import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Prisma } from "@corelearn/database";

import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";
import { assertCanPublish, lockedStorageOf } from "./limits.js";

/**
 * Two requests at once against the last place under a limit (DECISIONS 294).
 *
 * Each transaction counts, pauses, then writes. The pause is the window two
 * real requests would share: without a lock, both count before either has
 * written and both fit. With one, the second waits for the first to commit
 * and counts what it wrote.
 */

let fixture: LearningFixture;
const pause = (tx: Prisma.TransactionClient) => tx.$executeRaw`SELECT pg_sleep(0.3)`;

beforeAll(async () => {
  fixture = await buildLearningFixture();
});

afterAll(async () => {
  await fixture.cleanUp();
});

describe("the published-course limit", () => {
  it("lets only one of two simultaneous publishes take the last place", async () => {
    const { owner, tenantId } = fixture;
    const drafts = await Promise.all(
      ["race-a", "race-b"].map(
        async (slug) =>
          (
            await owner.course.create({
              data: {
                tenantId,
                title: slug,
                slug,
                summary: "",
                description: "",
                coverImageUrl: null,
                category: "Compliance",
                status: "DRAFT",
                visibility: "CATALOG",
                estimatedMinutes: 5,
                unitCount: 0,
                completionRule: "ALL_UNITS",
                certificateTemplateId: null,
                dueInDays: null,
              },
              select: { id: true },
            })
          ).id,
      ),
    );
    const published = await owner.course.count({
      where: { tenantId, status: "PUBLISHED" },
    });
    await owner.tenant.update({
      where: { id: tenantId },
      data: { publishedCourseLimit: published + 1 },
    });

    const results = await Promise.allSettled(
      drafts.map((id) =>
        owner.$transaction(async (tx) => {
          await assertCanPublish(tx, tenantId, id);
          await pause(tx);
          await tx.course.update({ where: { id }, data: { status: "PUBLISHED" } });
        }),
      ),
    );

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await owner.course.count({ where: { tenantId, status: "PUBLISHED" } })).toBe(
      published + 1,
    );
  });
});

describe("the storage limit", () => {
  it("does not let two uploads finishing together both fit into the room for one", async () => {
    const { owner, tenantId } = fixture;
    const admin = await owner.user.findFirstOrThrow({
      where: { tenantId, email: fixture.adminEmail },
      select: { id: true },
    });
    await owner.storedFile.deleteMany({ where: { tenantId } });
    await owner.tenant.update({ where: { id: tenantId }, data: { storageLimitGb: 1 } });

    // Each is 600 MB: either fits in 1 GB, both do not.
    const size = 600 * 1024 * 1024;
    const files = await Promise.all(
      ["a", "b"].map(
        async (name) =>
          (
            await owner.storedFile.create({
              data: {
                tenantId,
                purpose: "LESSON_VIDEO",
                key: `${tenantId}/LESSON_VIDEO/race-${name}`,
                fileName: `${name}.mp4`,
                contentType: "video/mp4",
                sizeBytes: 0,
                uploadedById: admin.id,
              },
              select: { id: true },
            })
          ).id,
      ),
    );

    // What files.service.ts does once the bytes are in: count, then settle.
    const results = await Promise.allSettled(
      files.map((id) =>
        owner.$transaction(async (tx) => {
          const room = await lockedStorageOf(tx, tenantId);
          await pause(tx);
          if (room.limitBytes !== null && room.usedBytes + size > room.limitBytes) {
            throw new Error("full");
          }
          await tx.storedFile.update({ where: { id }, data: { sizeBytes: size } });
        }),
      ),
    );

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const used = await owner.storedFile.aggregate({
      where: { tenantId },
      _sum: { sizeBytes: true },
    });
    expect(used._sum.sizeBytes).toBe(size);
  });
});
