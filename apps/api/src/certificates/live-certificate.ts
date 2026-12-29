import { type Prisma } from "@corelearn/database";

const DAY_MS = 86_400_000;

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

/**
 * One that still counts and runs out within `reminderDays`, the organisation's
 * own setting. These are the ones people are reminded about, and finishing
 * again renews them. DECISIONS 325.
 */
export function expiringCertificate(now: Date, reminderDays: number) {
  return {
    revokedAt: null,
    expiresAt: { gt: now, lte: windowEnd(now, reminderDays) },
  } satisfies Prisma.CertificateWhereInput;
}

/**
 * One that stops finishing again from earning another: it still counts, and
 * has longer left than that.
 */
export function lastingCertificate(now: Date, reminderDays: number) {
  return {
    revokedAt: null,
    OR: [{ expiresAt: null }, { expiresAt: { gt: windowEnd(now, reminderDays) } }],
  } satisfies Prisma.CertificateWhereInput;
}

/**
 * Any that has taken this one's place: the same person's, for the same course
 * or path, issued since and not revoked.
 */
export function renewalOf(certificate: {
  userId: string;
  courseId: string | null;
  pathId: string | null;
  issuedAt: Date;
}) {
  return {
    userId: certificate.userId,
    courseId: certificate.courseId,
    pathId: certificate.pathId,
    issuedAt: { gt: certificate.issuedAt },
    revokedAt: null,
  } satisfies Prisma.CertificateWhereInput;
}

/**
 * The expiring ones that have been renewed, by id. Nobody has anything left to
 * do about these, so what counts or lists the expiring ones leaves them out.
 *
 * In SQL because it compares two rows of one table, which a Prisma filter
 * cannot. `now` stays out of it: the columns hold no time zone, and a date in
 * a raw query is read in the database's. It has to be a transaction for the
 * organisation, because the scoped client does not reach raw queries.
 */
export async function renewedCertificateIds(
  tx: Prisma.TransactionClient,
  now: Date,
  reminderDays: number,
): Promise<string[]> {
  const expiring = await tx.certificate.findMany({
    where: expiringCertificate(now, reminderDays),
    select: { id: true },
  });
  if (expiring.length === 0) return [];

  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT old.id
    FROM certificates old
    WHERE old.id = ANY(${expiring.map((row) => row.id)})
      AND EXISTS (
        SELECT 1
        FROM certificates renewal
        WHERE renewal.user_id = old.user_id
          AND renewal.course_id IS NOT DISTINCT FROM old.course_id
          AND renewal.path_id IS NOT DISTINCT FROM old.path_id
          AND renewal.issued_at > old.issued_at
          AND renewal.revoked_at IS NULL
      )`;
  return rows.map((row) => row.id);
}

function windowEnd(now: Date, reminderDays: number): Date {
  return new Date(now.getTime() + reminderDays * DAY_MS);
}
