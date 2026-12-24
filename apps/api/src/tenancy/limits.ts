import { HttpStatus } from "@nestjs/common";
import {
  BYTES_PER_GB,
  CORELEARN_SUPPORT_EMAIL,
  FEATURE_OFF,
  LIMIT_REACHED,
  organisationFeatureLabel,
  organisationFeatures,
  peopleCount,
  type OrganisationFeature,
} from "@corelearn/contracts";
import { type Prisma } from "@corelearn/database";

import { ApiException } from "../common/api-error.js";

/**
 * What an organisation may hold, and which features it has: set by
 * CoreLearn's staff in the console, enforced here. See docs/DECISIONS.md 262
 * and 263.
 *
 * Every check reads the organisation's own row inside the transaction that
 * is about to add to it, so the answer and the change agree. A lower limit
 * never removes anything; it only refuses the next addition. The messages
 * are the ones on the approved design: what the limit is, how much of it is
 * used, and what to do about it.
 *
 * All of these take a transaction already scoped to the organisation, as the
 * application role — the console's own writes inside an organisation step
 * down to exactly that first.
 */

const WRITE_TO = `write to ${CORELEARN_SUPPORT_EMAIL}`;

/** Refused because the organisation is at a limit. 409: nothing is wrong with the request. */
export function limitReached(message: string): ApiException {
  return new ApiException({ code: LIMIT_REACHED, message }, HttpStatus.CONFLICT);
}

/** Refused because a feature is switched off for the organisation. */
export function featureOff(feature: OrganisationFeature): ApiException {
  return new ApiException(
    {
      code: FEATURE_OFF,
      message: `${organisationFeatureLabel(feature)} is not part of your plan. To add it, ${WRITE_TO}.`,
    },
    HttpStatus.FORBIDDEN,
  );
}

/** The people who hold a place: active, and invited but not yet in. */
export const SEAT_STATUSES = ["ACTIVE", "INVITED"] as const;

/**
 * Waits for anybody else counting the same limit for this organisation, then
 * holds it until the transaction ends. Without it, two requests at once each
 * count before either has written, and both fit into the last place
 * (DECISIONS 294). One lock per limit, so an upload never waits on an invitation.
 */
async function queueFor(
  tx: Prisma.TransactionClient,
  limit: "seats" | "published" | "storage",
  tenantId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${limit}:${tenantId}`}))`;
}

export type Seats = { name: string; limit: number | null; used: number };

/**
 * How many places are taken, having first queued behind anybody else who is
 * counting them for this organisation — or two invitations sent at once
 * could each see the last free place. The lock lasts for the transaction.
 */
export async function seatsOf(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<Seats> {
  await queueFor(tx, "seats", tenantId);
  const [tenant, used] = await Promise.all([
    tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { name: true, seatLimit: true },
    }),
    tx.user.count({ where: { tenantId, status: { in: [...SEAT_STATUSES] } } }),
  ]);
  return { name: tenant.name, limit: tenant.seatLimit, used };
}

/** Refuses unless `adding` more people fit. `inviting` words it for an invitation list. */
export async function assertSeats(
  tx: Prisma.TransactionClient,
  tenantId: string,
  adding: number,
  inviting: boolean,
): Promise<void> {
  if (adding <= 0) return;
  const seats = await seatsOf(tx, tenantId);
  if (seats.limit === null || seats.used + adding <= seats.limit) return;

  const room = Math.max(0, seats.limit - seats.used);
  const taken =
    room === 0
      ? "every place is taken"
      : `${String(seats.used)} ${seats.used === 1 ? "place is" : "places are"} taken`;
  const fix = `${room > 0 && inviting ? `Invite ${String(room)}, deactivate` : "Deactivate"} somebody who has left, or ${WRITE_TO} to add places.`;

  throw limitReached(
    inviting
      ? `Nobody was invited. ${seats.name} has room for ${peopleCount(seats.limit)} and ${taken}, so ${String(adding)} more will not fit. ${fix}`
      : `${seats.name} has room for ${peopleCount(seats.limit)} and ${taken}. ${fix}`,
  );
}

/** Refuses unless one more course can be published. `courseId` is the one being published. */
export async function assertCanPublish(
  tx: Prisma.TransactionClient,
  tenantId: string,
  courseId: string,
): Promise<void> {
  await queueFor(tx, "published", tenantId);
  const { publishedCourseLimit: limit } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { publishedCourseLimit: true },
  });
  if (limit === null) return;

  // Publishing one that is already published changes nothing, so it is left out.
  const others = await tx.course.count({
    where: { tenantId, status: "PUBLISHED", id: { not: courseId } },
  });
  if (others < limit) return;

  throw limitReached(
    `Your organisation can have ${String(limit)} published ${limit === 1 ? "course" : "courses"}, and it has ${String(others)}. Archive one you no longer need, or ${WRITE_TO} to add more.`,
  );
}

export type StorageRoom = {
  /** Null when there is no limit. */
  limitBytes: number | null;
  usedBytes: number;
};

export async function storageOf(
  tx: Pick<Prisma.TransactionClient, "tenant" | "storedFile">,
  tenantId: string,
): Promise<StorageRoom> {
  const [tenant, sum] = await Promise.all([
    tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { storageLimitGb: true },
    }),
    tx.storedFile.aggregate({ where: { tenantId }, _sum: { sizeBytes: true } }),
  ]);
  return {
    limitBytes:
      tenant.storageLimitGb === null ? null : tenant.storageLimitGb * BYTES_PER_GB,
    usedBytes: sum._sum.sizeBytes ?? 0,
  };
}

/**
 * The storage in use, having queued behind any other upload finishing for
 * this organisation. Called where a file's size is settled, so two uploads
 * finishing together cannot each see the room the other is about to take.
 */
export async function lockedStorageOf(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<StorageRoom> {
  await queueFor(tx, "storage", tenantId);
  return storageOf(tx, tenantId);
}

/** What the uploader is told when a file does not fit. */
export function storageFull(fileName: string | null, limitBytes: number): ApiException {
  const gb = String(Math.round(limitBytes / BYTES_PER_GB));
  return limitReached(
    `${fileName ? `${fileName} was` : "That file was"} not uploaded. Your organisation has used its ${gb} GB of storage. Remove files you no longer need, or ${WRITE_TO} for more. Everything already uploaded still works.`,
  );
}

/** Which features the organisation has. */
export async function featuresOf(
  tx: Pick<Prisma.TransactionClient, "tenant">,
  tenantId: string,
): Promise<Record<OrganisationFeature, boolean>> {
  const { featuresDisabled } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { featuresDisabled: true },
  });
  return organisationFeatures(featuresDisabled);
}

export async function assertFeature(
  tx: Pick<Prisma.TransactionClient, "tenant">,
  tenantId: string,
  feature: OrganisationFeature,
): Promise<void> {
  if (!(await featuresOf(tx, tenantId))[feature]) throw featureOff(feature);
}
