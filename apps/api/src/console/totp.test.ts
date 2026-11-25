import { describe, expect, it } from "vitest";

import {
  base32Decode,
  base32Encode,
  generateRecoveryCode,
  generateTotpSecret,
  groupSecret,
  normaliseRecoveryCode,
  otpauthUri,
  totpCode,
  totpStep,
  verifyTotp,
} from "./totp.js";

/** RFC 6238's test secret: the ASCII bytes of "12345678901234567890". */
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("base32", () => {
  it("matches RFC 4648's vectors, without padding", () => {
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Encode(Buffer.from("fooba"))).toBe("MZXW6YTB");
    expect(base32Decode("MZXW6YTBOI").toString()).toBe("foobar");
  });

  it("reads a key as a person types it: lower case, in groups", () => {
    expect(base32Decode("mzxw 6ytb oi").toString()).toBe("foobar");
  });
});

describe("the code for a moment", () => {
  // RFC 6238 appendix B, SHA1, truncated to the six digits apps show.
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
  ])("at %i seconds is %s", (seconds, code) => {
    expect(totpCode(RFC_SECRET, totpStep(seconds * 1000))).toBe(code);
  });
});

describe("checking a code", () => {
  const at = 1234567890 * 1000;
  const step = totpStep(at);

  it("accepts this step's code, and the one either side", () => {
    expect(verifyTotp(RFC_SECRET, "005924", { at })).toBe(step);
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 1), { at })).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step + 1), { at })).toBe(step + 1);
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step + 2), { at })).toBeNull();
  });

  it("reads a code typed with a space in it", () => {
    expect(verifyTotp(RFC_SECRET, "005 924", { at })).toBe(step);
  });

  it("refuses a code already used, and anything older", () => {
    expect(verifyTotp(RFC_SECRET, "005924", { at, after: step })).toBeNull();
    expect(
      verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 1), { at, after: step }),
    ).toBeNull();
    // The next one still works.
    expect(
      verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step + 1), { at, after: step }),
    ).toBe(step + 1);
  });

  it("refuses anything that is not six digits", () => {
    for (const code of ["", "12345", "1234567", "abcdef", "00592x"]) {
      expect(verifyTotp(RFC_SECRET, code, { at })).toBeNull();
    }
  });
});

describe("what the app is given", () => {
  it("makes a 160-bit secret an authenticator will take", () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(secret)).toHaveLength(20);
    expect(groupSecret("JBSWY3DPEHPK3PXP")).toBe("JBSW Y3DP EHPK 3PXP");
  });

  it("names the account and the issuer in the QR code's address", () => {
    const uri = otpauthUri({
      secret: "JBSWY3DPEHPK3PXP",
      account: "ada@corelearn.test",
      issuer: "CoreLearn Console",
    });
    expect(uri).toBe(
      "otpauth://totp/CoreLearn%20Console:ada%40corelearn.test?secret=JBSWY3DPEHPK3PXP&issuer=CoreLearn+Console&algorithm=SHA1&digits=6&period=30",
    );
  });
});

describe("recovery codes", () => {
  it("are eight characters in two halves, with nothing easily misread", () => {
    for (let index = 0; index < 50; index += 1) {
      expect(generateRecoveryCode()).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    }
  });

  it("are compared without their dash, case or spaces", () => {
    expect(normaliseRecoveryCode(" 7kq2-m9xa ")).toBe("7KQ2M9XA");
    expect(normaliseRecoveryCode("7KQ2 M9XA")).toBe("7KQ2M9XA");
    expect(normaliseRecoveryCode("123456")).toBeNull();
    expect(normaliseRecoveryCode("7KQ2-M9X")).toBeNull();
  });
});
