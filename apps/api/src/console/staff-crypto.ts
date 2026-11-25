import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Keeping an authenticator's secret so that a copy of the database is not a
 * copy of everybody's second factor.
 *
 * A password is hashed because it only ever has to be compared. A TOTP secret
 * has to be read back to work out the code, so it is encrypted instead:
 * AES-256-GCM, under a key derived from SESSION_SECRET — which lives in the
 * server's environment and in no backup of the database. Somebody with a
 * dump alone has ciphertext.
 *
 * The consequence is in DEPLOY.md: changing SESSION_SECRET makes every stored
 * secret unreadable, and every member of staff sets two-factor up again:
 * `staff:create --email … --reset-two-factor` clears one account's from the
 * server, for when nobody is left who can sign in to do it from the console.
 */

const VERSION = "v1";

function keyFrom(sessionSecret: string): Buffer {
  return Buffer.from(
    hkdfSync("sha256", sessionSecret, "corelearn", "staff two-factor secret", 32),
  );
}

export function encryptSecret(plaintext: string, sessionSecret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(sessionSecret), iv);
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), body]
    .map((part) => (typeof part === "string" ? part : part.toString("base64url")))
    .join(".");
}

/** The secret, or null if it cannot be read: a changed key, or a damaged value. */
export function decryptSecret(stored: string, sessionSecret: string): string | null {
  const [version, iv, tag, body] = stored.split(".");
  if (version !== VERSION || !iv || !tag || !body) return null;
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      keyFrom(sessionSecret),
      Buffer.from(iv, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(body, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}
