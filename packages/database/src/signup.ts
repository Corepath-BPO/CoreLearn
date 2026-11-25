import type { PrismaClient } from "./generated/prisma/client";

/**
 * Sign-up requests, through the two functions that are the only way the
 * application role can reach them: one records a request, the other marks its
 * email confirmed. Neither hands back anything an account could be made
 * from; deciding a request and creating its organisation is the console's
 * work, in `console.ts`. See docs/DECISIONS.md 194 and 230.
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

export type ConfirmedSignupRequest = {
  email: string;
  organisationName: string;
  slug: string;
};

/**
 * Marks the request with this token confirmed and says whose it was, or null
 * if there is none — unknown, used, or expired, which are one answer.
 */
export async function confirmSignupRequest(
  client: PrismaClient,
  tokenHash: string,
): Promise<ConfirmedSignupRequest | null> {
  const rows = await client.$queryRaw<
    { email: string; organisation_name: string; slug: string }[]
  >`SELECT * FROM app_confirm_signup_request(${tokenHash})`;

  const row = rows[0];
  if (!row) return null;
  return { email: row.email, organisationName: row.organisation_name, slug: row.slug };
}
