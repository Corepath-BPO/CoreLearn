import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@corelearn/database";

import { type PointsService } from "../gamification/points.service.js";
import { type NotifyService } from "../notify/notify.service.js";
import { type PrismaService } from "../prisma/prisma.service.js";
import { type EnrollmentRollup } from "../progress/rollup.service.js";
import { type RequestContext } from "../tenancy/request-context.js";
import { QuizzesService } from "./quizzes.service.js";

/**
 * What Start does when the database refuses the new attempt (COR-29 F11).
 *
 * Two presses that overlap both count the same attempts and ask for the same
 * number; the unique index lets one through and refuses the other. The race
 * itself is in the integration test. This pins down what the losing press
 * gets back, without depending on the two requests happening to overlap.
 */

const openAttempt = {
  id: "att_won",
  quizId: "quiz_1",
  userId: "usr_ada",
  attemptNumber: 1,
  answers: [],
  results: [],
  score: 0,
  passed: false,
  awaitingMarking: false,
  startedAt: new Date("2026-12-24T00:00:00Z"),
  submittedAt: null,
};

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError("database said no", {
    code,
    clientVersion: "test",
  });
}

/** A service whose attempt insert fails with `refusal`. */
function startWith(refusal: Error, open: typeof openAttempt | null) {
  const findFirst = vi.fn(() => Promise.resolve(open));
  const prisma = {
    transaction: vi.fn(() => Promise.reject(refusal)),
    scoped: { quizAttempt: { findFirst } },
  };
  const context = {
    requireSession: () => ({ userId: "usr_ada", tenantId: "tnt_1" }),
  };
  const service = new QuizzesService(
    prisma as unknown as PrismaService,
    context as unknown as RequestContext,
    {} as EnrollmentRollup,
    {} as PointsService,
    {} as NotifyService,
  );
  return { start: () => service.start("quiz_1"), findFirst };
}

describe("starting a quiz the database refuses", () => {
  it("gives the losing press the attempt the winning press opened", async () => {
    const { start, findFirst } = startWith(prismaError("P2002"), openAttempt);

    await expect(start()).resolves.toMatchObject({ id: "att_won", attemptNumber: 1 });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { quizId: "quiz_1", userId: "usr_ada", submittedAt: null },
      }),
    );
  });

  it("says it conflicts when there is no open attempt to give back", async () => {
    const { start } = startWith(prismaError("P2002"), null);

    await expect(start()).rejects.toMatchObject({
      status: 409,
      response: { code: "CONFLICT" },
    });
  });

  it("leaves any other database error as it was", async () => {
    const refusal = prismaError("P2025");
    const { start, findFirst } = startWith(refusal, openAttempt);

    await expect(start()).rejects.toBe(refusal);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("leaves an error that is not the database's as it was", async () => {
    const refusal = new Error("something else");
    const { start, findFirst } = startWith(refusal, openAttempt);

    await expect(start()).rejects.toBe(refusal);
    expect(findFirst).not.toHaveBeenCalled();
  });
});
