import type { Prisma, PrismaClient } from "./generated/prisma/client";

/**
 * Sign-up requests, through the two functions that are the only way the
 * application role can reach them. See the signup_requests migration and
 * docs/DECISIONS.md 194.
 */

export type NewSignupRequest = {
  email: string;
  firstName: string;
  lastName: string;
  organisationName: string;
  slug: string;
  passwordHash: string;
  tokenHash: string;
  expiresAt: Date;
};

export type ClaimedSignupRequest = {
  email: string;
  firstName: string;
  lastName: string;
  organisationName: string;
  slug: string;
  passwordHash: string;
};

export async function createSignupRequest(
  client: PrismaClient,
  request: NewSignupRequest,
): Promise<void> {
  await client.$executeRaw`
    SELECT app_create_signup_request(
      ${request.email}, ${request.firstName}, ${request.lastName},
      ${request.organisationName}, ${request.slug}, ${request.passwordHash},
      ${request.tokenHash}, ${request.expiresAt}::timestamp
    )`;
}

/**
 * Marks the request with this token confirmed and returns it, or null if there
 * is none — unknown, used, or expired, which are one answer.
 *
 * Takes a transaction: the claim belongs in the one that creates the
 * organisation, so a failure there gives the request back.
 */
export async function claimSignupRequest(
  tx: Prisma.TransactionClient,
  tokenHash: string,
): Promise<ClaimedSignupRequest | null> {
  const rows = await tx.$queryRaw<
    {
      email: string;
      first_name: string;
      last_name: string;
      organisation_name: string;
      slug: string;
      password_hash: string;
    }[]
  >`SELECT * FROM app_claim_signup_request(${tokenHash})`;

  const row = rows[0];
  if (!row) return null;
  return {
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    organisationName: row.organisation_name,
    slug: row.slug,
    passwordHash: row.password_hash,
  };
}
