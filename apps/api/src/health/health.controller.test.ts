import { HttpStatus } from "@nestjs/common";
import { describe, expect, it } from "vitest";

import { ApiException } from "../common/api-error.js";
import { type PrismaService } from "../prisma/prisma.service.js";
import { HealthController } from "./health.controller.js";

/**
 * Readiness decides whether the server's update keeps a release or puts the
 * previous one back, so the case that matters is the database not answering:
 * that has to be a 503, never a 200. The 200 is covered end to end in
 * auth.integration.test.ts, against a real database.
 */

function controller(ping: () => Promise<void>): HealthController {
  return new HealthController({ ping } as unknown as PrismaService);
}

const answers = (): Promise<void> => Promise.resolve();

describe("readiness", () => {
  it("is ready when the database answers", async () => {
    await expect(controller(answers).ready()).resolves.toEqual({
      status: "ready",
    });
  });

  it("is a 503 when the database does not", async () => {
    const failing = controller(() =>
      Promise.reject(new Error("connect ECONNREFUSED 10.0.0.5:5432")),
    );

    const error = await failing.ready().then(
      () => null,
      (thrown: unknown) => thrown,
    );

    expect(error).toBeInstanceOf(ApiException);
    expect((error as ApiException).getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    // Nothing about the database's address reaches the caller.
    expect((error as ApiException).body).toEqual({
      code: "UNAVAILABLE",
      message: "The service cannot reach its database.",
    });
  });

  it("does not need the database to be alive", () => {
    expect(controller(answers).live().status).toBe("ok");
  });
});
