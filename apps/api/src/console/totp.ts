import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Time-based one-time passwords: RFC 6238, as every authenticator app speaks
 * it — HMAC-SHA1, six digits, a new code every thirty seconds.
 *
 * Written out rather than installed. It is forty lines of arithmetic over
 * `node:crypto`, the RFC publishes test vectors that totp.test.ts checks them
 * against, and it sits on the one sign-in that opens every organisation: the
 * fewer strangers in that path the better. See docs/DECISIONS.md 260.
 */

const STEP_SECONDS = 30;
const DIGITS = 6;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** RFC 4648 base32, without padding: what an authenticator's "enter a key" takes. */
export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index === -1) throw new Error("Not base32.");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** A new secret: 160 bits, the size the RFC recommends, as base32. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/** Which thirty-second step a moment falls in. */
export function totpStep(at: Date | number = Date.now()): number {
  const ms = typeof at === "number" ? at : at.getTime();
  return Math.floor(ms / 1000 / STEP_SECONDS);
}

/** The code for one step. */
export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = (digest.at(-1) ?? 0) & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

/**
 * The step a code is right for, or null.
 *
 * One step either side of now is accepted, for a phone whose clock is a
 * little out and for somebody who types slowly. `after` is the last step a
 * code was accepted for: nothing at or before it is accepted again, so a code
 * read over a shoulder is no use a second time.
 */
export function verifyTotp(
  secret: string,
  code: string,
  options: { at?: Date | number; after?: number | null } = {},
): number | null {
  const digits = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return null;

  const now = totpStep(options.at);
  for (const step of [now, now - 1, now + 1]) {
    if (options.after != null && step <= options.after) continue;
    const expected = Buffer.from(totpCode(secret, step));
    if (timingSafeEqual(expected, Buffer.from(digits))) return step;
  }
  return null;
}

/** What the QR code holds: the address an authenticator app reads a secret from. */
export function otpauthUri(input: {
  secret: string;
  account: string;
  issuer: string;
}): string {
  const label = `${encodeURIComponent(input.issuer)}:${encodeURIComponent(input.account)}`;
  const query = new URLSearchParams({
    secret: input.secret,
    issuer: input.issuer,
    algorithm: "SHA1",
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

/** "JBSW Y3DP EHPK 3PXP": the secret in fours, for typing in by hand. */
export function groupSecret(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

/** Letters and digits that cannot be mistaken for each other when written down. */
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const RECOVERY_CODE_COUNT = 8;

/** A recovery code: `7KQ2-M9XA`, forty bits. */
export function generateRecoveryCode(): string {
  const pick = () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)] ?? "A";
  const half = () => Array.from({ length: 4 }, pick).join("");
  return `${half()}-${half()}`;
}

/** A typed recovery code as it is stored and compared: upper case, no dash or spaces. */
export function normaliseRecoveryCode(code: string): string | null {
  const clean = code.toUpperCase().replace(/[\s-]/g, "");
  return /^[A-Z2-9]{8}$/.test(clean) ? clean : null;
}
