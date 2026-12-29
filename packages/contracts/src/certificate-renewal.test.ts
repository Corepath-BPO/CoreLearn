import { describe, expect, it } from "vitest";

import { CertificateSchema, isRenewed, type Certificate } from "./enrollment";

function certificate(id: string, overrides: Partial<Certificate> = {}): Certificate {
  return CertificateSchema.parse({
    id,
    tenantId: "ten_1",
    userId: "usr_1",
    courseId: "crs_1",
    pathId: null,
    templateId: "tpl_1",
    title: "Fire Safety",
    learnerName: "Ada Fixture",
    verificationCode: `NW-${id}`,
    issuedAt: "2026-01-10T09:00:00.000Z",
    expiresAt: "2027-01-10T09:00:00.000Z",
    ...overrides,
  });
}

describe("isRenewed", () => {
  const old = certificate("cer_old");
  const later = "2026-12-29T09:00:00.000Z";

  it("is true of the older of two for one course, whatever order they come in", () => {
    const renewal = certificate("cer_new", { issuedAt: later });

    expect(isRenewed(old, [old, renewal])).toBe(true);
    expect(isRenewed(old, [renewal, old])).toBe(true);
    expect(isRenewed(renewal, [old, renewal])).toBe(false);
  });

  it("is true of the older of two for one path", () => {
    const path = { courseId: null, pathId: "pth_1" } as Partial<Certificate>;
    const first = certificate("cer_old", path);

    expect(
      isRenewed(first, [first, certificate("cer_new", { ...path, issuedAt: later })]),
    ).toBe(true);
  });

  it("is not true because of somebody else's, or another course's or path's", () => {
    expect(isRenewed(old, [old])).toBe(false);
    for (const other of [
      { userId: "usr_2" },
      { courseId: "crs_2" },
      { courseId: null, pathId: "pth_1" },
    ] as Partial<Certificate>[]) {
      const theirs = certificate("cer_new", { ...other, issuedAt: later });
      expect(isRenewed(old, [old, theirs])).toBe(false);
    }
  });
});
