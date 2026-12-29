import { describe, expect, it } from "vitest";
import { type Prisma } from "@corelearn/database";

import { ApiException } from "../common/api-error.js";
import {
  assertLessonOpen,
  assertMayOpenLesson,
  assertMayReadBrief,
} from "./lesson-locks.js";

/**
 * A lesson that cannot be found is refused, not waved through. The routes
 * load the lesson in the same transaction, so this is the last line rather
 * than the first, and nothing past the lookup should be asked.
 */
const noLesson = {
  unit: { findUnique: () => Promise.resolve(null) },
} as unknown as Prisma.TransactionClient;

const session = { userId: "user-1", role: "LEARNER" as const };

async function refusal(check: Promise<void>): Promise<string | null> {
  try {
    await check;
    return null;
  } catch (error) {
    return error instanceof ApiException ? error.body.code : String(error);
  }
}

describe("a lesson that is not there", () => {
  it("is refused by assertMayOpenLesson", async () => {
    expect(await refusal(assertMayOpenLesson(noLesson, session, "missing"))).toBe(
      "NOT_FOUND",
    );
  });

  it("is refused by assertMayReadBrief, to an administrator too", async () => {
    for (const role of ["LEARNER", "ADMIN"] as const) {
      expect(
        await refusal(assertMayReadBrief(noLesson, { ...session, role }, "missing")),
      ).toBe("NOT_FOUND");
    }
  });

  it("is refused by assertLessonOpen", async () => {
    expect(
      await refusal(assertLessonOpen(noLesson, { userId: "user-1", unitId: "missing" })),
    ).toBe("NOT_FOUND");
  });
});
