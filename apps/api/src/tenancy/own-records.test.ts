import { describe, expect, it, vi } from "vitest";
import { type Prisma } from "@corelearn/database";

import { ApiException } from "../common/api-error.js";
import { assertOwn } from "./own-records.js";

/**
 * The counting rule on its own. That row-level security is what hides another
 * organisation's rows is proved against the database, in
 * cross-organisation.integration.test.ts.
 */
function txFinding(found: number) {
  const count = vi.fn().mockResolvedValue(found);
  const tx = {
    group: { count },
    course: { count },
    learningPath: { count },
    user: { count },
  } as unknown as Prisma.TransactionClient;
  return { tx, count };
}

describe("assertOwn", () => {
  it("asks nothing for an empty list", async () => {
    const { tx, count } = txFinding(0);
    await assertOwn(tx, "group", "groupIds", []);
    expect(count).not.toHaveBeenCalled();
  });

  it("passes when every id is found, counting a repeated id once", async () => {
    const { tx, count } = txFinding(2);
    await assertOwn(tx, "course", "autoEnrollCourseIds", ["a", "b", "a"]);
    expect(count).toHaveBeenCalledWith({ where: { id: { in: ["a", "b"] } } });
  });

  it("refuses with a 422 on the field when one is missing", async () => {
    const { tx } = txFinding(1);
    const refusal = await assertOwn(tx, "path", "autoEnrollPathIds", ["a", "b"]).catch(
      (error: unknown) => error,
    );

    expect(refusal).toBeInstanceOf(ApiException);
    const { body } = refusal as ApiException;
    expect((refusal as ApiException).getStatus()).toBe(422);
    expect(body.code).toBe("VALIDATION_FAILED");
    expect(body.message).toBe("One of those learning paths no longer exists.");
    expect(body.fieldErrors).toEqual({
      autoEnrollPathIds: ["One of those learning paths no longer exists."],
    });
  });
});
