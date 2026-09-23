import * as argon2 from "argon2";

/**
 * Password hashing parameters, defined once.
 *
 * They live in the database package rather than the API because the seeder
 * writes hashes and the API reads them, and two places choosing their own
 * cost parameters is how you end up with accounts that verify at different
 * strengths depending on which one created them.
 *
 * argon2id, with OWASP's second recommended configuration: 19 MiB of memory,
 * two passes, one lane. The memory cost is the point — it is what makes
 * attacking these on a GPU expensive, and it is the parameter that most often
 * gets quietly lowered to make a test suite faster.
 *
 * Raising any of these later is safe and needs no migration: the parameters
 * are encoded in the hash string itself, so existing hashes keep verifying
 * against the settings they were made with, and `needsRehash` below says when
 * one is due to be upgraded on the next successful sign-in.
 */
export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export async function hashPassword(plaintext: string): Promise<string> {
  return argon2.hash(plaintext, ARGON2_OPTIONS);
}

/**
 * Checks a password against a stored hash.
 *
 * Returns false rather than throwing on a malformed hash. A row whose hash is
 * corrupt should fail to authenticate, not crash the sign-in endpoint — and
 * an endpoint that throws for one account and returns cleanly for another is
 * an endpoint that tells an attacker which accounts exist.
 */
export async function verifyPassword(hash: string, plaintext: string): Promise<boolean> {
  try {
    // No options passed, deliberately. Verification reads the cost parameters
    // out of the encoded digest rather than being told them — which is what
    // lets the settings above be raised without invalidating a single existing
    // password. Passing ARGON2_OPTIONS here is a type error precisely because
    // it would be meaningless.
    return await argon2.verify(hash, plaintext);
  } catch {
    return false;
  }
}

/**
 * Whether a hash was made with weaker parameters than the ones above.
 *
 * Called after a successful sign-in, which is the only moment the plaintext is
 * available to rehash with. Upgrading costs then is invisible; there is no
 * other opportunity without asking people to reset passwords that are fine.
 */
export function needsRehash(hash: string): boolean {
  try {
    return argon2.needsRehash(hash, ARGON2_OPTIONS);
  } catch {
    // Unparseable, so it cannot be verified against either. Treat it as due
    // for replacement; the sign-in it belongs to will have failed anyway.
    return true;
  }
}
