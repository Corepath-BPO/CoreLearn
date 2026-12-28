import { describe, expect, it } from "vitest";

import { AcceptInviteRequestSchema } from "./auth";
import { SignupRequestSchema } from "./signup";

const invite = {
  token: "t",
  password: "a-long-enough-password",
  confirmPassword: "a-long-enough-password",
};

describe("a name somebody gives themselves", () => {
  it("is trimmed", () => {
    const parsed = AcceptInviteRequestSchema.parse({
      ...invite,
      firstName: "  Ada ",
      lastName: " Lovelace",
    });
    expect(parsed.firstName).toBe("Ada");
    expect(parsed.lastName).toBe("Lovelace");
  });

  it("is refused when it is only spaces", () => {
    const result = AcceptInviteRequestSchema.safeParse({
      ...invite,
      firstName: "   ",
      lastName: "Lovelace",
    });
    expect(result.success).toBe(false);
  });

  it("is refused past 80 characters, on an invitation and at sign-up", () => {
    const long = "A".repeat(81);
    expect(
      AcceptInviteRequestSchema.safeParse({ ...invite, firstName: long, lastName: "L" })
        .success,
    ).toBe(false);
    expect(
      AcceptInviteRequestSchema.safeParse({ ...invite, firstName: "A", lastName: long })
        .success,
    ).toBe(false);
    const signup = SignupRequestSchema.safeParse({ firstName: long });
    expect(signup.error?.issues.some((issue) => issue.path[0] === "firstName")).toBe(
      true,
    );
  });

  it("allows 80", () => {
    expect(
      AcceptInviteRequestSchema.safeParse({
        ...invite,
        firstName: "A".repeat(80),
        lastName: "L",
      }).success,
    ).toBe(true);
  });
});
