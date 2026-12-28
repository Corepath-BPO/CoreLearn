import { describe, expect, it } from "vitest";

import { latestFailure } from "./latest-failure";

const failed = new Error("Couldn't add the lesson.");
const older = new Error("Couldn't add the module.");

describe("the add error under the button", () => {
  it("goes away once a later add has worked", () => {
    expect(
      latestFailure({ error: failed, submittedAt: 1 }, { error: null, submittedAt: 2 }),
    ).toBeNull();
  });

  it("is the newer of two failures, not the first one listed", () => {
    expect(
      latestFailure({ error: older, submittedAt: 1 }, { error: failed, submittedAt: 2 }),
    ).toBe(failed);
    expect(
      latestFailure({ error: failed, submittedAt: 2 }, { error: older, submittedAt: 1 }),
    ).toBe(failed);
  });

  it("is the failure of the only action that has run", () => {
    expect(
      latestFailure({ error: null, submittedAt: 0 }, { error: failed, submittedAt: 3 }),
    ).toBe(failed);
  });

  it("is nothing before anything has run", () => {
    expect(
      latestFailure({ error: null, submittedAt: 0 }, { error: null, submittedAt: 0 }),
    ).toBeNull();
  });
});
