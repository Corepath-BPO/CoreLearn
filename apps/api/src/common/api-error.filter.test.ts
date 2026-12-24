import { describe, expect, it, vi } from "vitest";
import { type ArgumentsHost } from "@nestjs/common";
import { Prisma } from "@corelearn/database";

import { ApiErrorFilter } from "./api-error.filter.js";
import { conflict } from "./api-error.js";

/** What the filter sent: the status and the body, nothing else. */
function sent(exception: unknown): { status: number; body: unknown } {
  const out = { status: 0, body: undefined as unknown };
  const response = {
    status(code: number) {
      out.status = code;
      return this;
    },
    json(body: unknown) {
      out.body = body;
      return this;
    },
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;

  const filter = new ApiErrorFilter();
  // The 500 path logs the exception; keep the test output clean.
  vi.spyOn(
    (filter as unknown as { logger: { error: () => void } }).logger,
    "error",
  ).mockImplementation(() => undefined);
  filter.catch(exception, host);
  return out;
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError("database said no", {
    code,
    clientVersion: "test",
  });
}

describe("the API error filter", () => {
  it("turns a unique-constraint refusal into a 409", () => {
    const { status, body } = sent(prismaError("P2002"));
    expect(status).toBe(409);
    expect(body).toMatchObject({ code: "CONFLICT" });
    expect(JSON.stringify(body)).not.toContain("database said no");
  });

  it("turns a missing record into a 404", () => {
    const { status, body } = sent(prismaError("P2025"));
    expect(status).toBe(404);
    expect(body).toMatchObject({ code: "NOT_FOUND" });
    expect(JSON.stringify(body)).not.toContain("database said no");
  });

  it("still hides any other database error behind a 500", () => {
    const { status, body } = sent(prismaError("P2028"));
    expect(status).toBe(500);
    expect(body).toMatchObject({ code: "UNKNOWN" });
    expect(JSON.stringify(body)).not.toContain("database said no");
  });

  it("passes through what a service threw on purpose", () => {
    const { status, body } = sent(conflict("Already taken."));
    expect(status).toBe(409);
    expect(body).toEqual({ code: "CONFLICT", message: "Already taken." });
  });
});
