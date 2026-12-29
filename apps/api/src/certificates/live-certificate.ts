import { type Prisma } from "@corelearn/database";

/**
 * A certificate that still counts: not revoked, and not expired by `now`.
 *
 * The same line the public check draws (`verify`): one that expires at this
 * very moment has expired.
 */
export function liveCertificate(now: Date) {
  return {
    revokedAt: null,
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  } satisfies Prisma.CertificateWhereInput;
}
