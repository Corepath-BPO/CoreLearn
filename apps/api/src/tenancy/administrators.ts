import { type Prisma } from "@corelearn/database";

import { permissionsFor } from "../auth/permissions.js";
import { forbidden, notAllowed } from "../common/api-error.js";
import { type SessionContext } from "./request-context.js";

/**
 * Who runs an organisation, and the one rule everything here keeps: its owner
 * is always an active administrator, so there is always at least one. See
 * docs/DECISIONS.md 313.
 */

const ADMINISTRATORS = ["ADMIN", "SUPER_ADMIN"] as const;

type Role = Prisma.UserGetPayload<{ select: { role: true } }>["role"];

function isAdministrator(role: Role): boolean {
  return ADMINISTRATORS.some((administrator) => administrator === role);
}

/**
 * Waits for anybody else changing who runs this organisation, then holds it
 * until the transaction ends: changing a role, deactivating somebody, and
 * handing ownership over, from inside the organisation or from the console.
 *
 * Without it, ownership could go to somebody while they were being made a
 * learner: each request would check, find nothing wrong, and write. Whatever
 * the check reads has to be read after this.
 */
export async function lockAdministrators(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`administrators:${tenantId}`}))`;
}

/**
 * Takes the lock, and refuses somebody who stopped being an administrator
 * while they waited for it. The guard asked when the request arrived; the
 * change they were waiting behind may have been to them.
 */
export async function lockAsPeopleManager(
  tx: Prisma.TransactionClient,
  session: SessionContext,
): Promise<void> {
  await lockAdministrators(tx, session.tenantId);
  const actor = await tx.user.findUnique({
    where: { id: session.userId },
    select: { role: true, status: true },
  });
  if (
    actor?.status !== "ACTIVE" ||
    !permissionsFor({ id: session.userId, role: actor.role }).includes("user:edit")
  ) {
    throw forbidden();
  }
}

/**
 * Refuses unless the actor may stop this person being an administrator,
 * whether by deactivating them or by changing their role. Somebody who is
 * not one is nobody's exception. Call it holding the lock.
 *
 * The owner is nobody's to remove, and another administrator only the
 * owner's, so two administrators cannot lock each other out. It has to be the
 * same rule for both: if any administrator could make another a learner, they
 * could then deactivate them.
 */
export async function assertMayRemoveAdministrator(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    actorId: string;
    person: { id: string; role: Role };
    /** What to say to an administrator who is not the owner. */
    ownerOnly: string;
  },
): Promise<void> {
  const { tenantId, actorId, person, ownerOnly } = input;

  const { ownerId } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { ownerId: true },
  });
  if (person.id === ownerId) {
    throw notAllowed(
      "This is the organisation's owner. They have to hand ownership to another administrator first.",
    );
  }
  if (!isAdministrator(person.role)) return;
  if (actorId !== ownerId) throw notAllowed(ownerOnly);

  // Otherwise an organisation can lock itself out of its own settings.
  const remaining = await tx.user.count({
    where: {
      role: { in: [...ADMINISTRATORS] },
      status: "ACTIVE",
      id: { not: person.id },
    },
  });
  if (remaining === 0) {
    throw notAllowed(
      "This is the last active administrator. Make somebody else an administrator first.",
    );
  }
}
