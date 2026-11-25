import { type Prisma, type PrismaClient } from "./generated/prisma/client";

/**
 * One transaction as `corelearn_console`, the role CoreLearn's own staff work
 * through.
 *
 * The API connects as the application role, which can read no staff table and
 * no organisation but the one a request is for. The console needs both. Rather
 * than a second connection as a stronger role, the application role is a
 * member of `corelearn_console` WITH SET and without inheriting: it gains
 * nothing by being one until it says `SET LOCAL ROLE`, and that lasts exactly
 * as long as the transaction it is said in — the same shape as
 * `app.tenant_id`, and for the same reason: a pooled connection must not carry
 * anything into the next request that borrows it.
 *
 * What the console role may read and change is the list of grants and
 * policies in the platform_console migration. It does not bypass row level
 * security either. See docs/DECISIONS.md 228.
 */
export async function withConsoleTransaction<T>(
  client: PrismaClient,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { timeoutMs?: number; maxWaitMs?: number },
): Promise<T> {
  return client.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE corelearn_console`;
      return work(tx);
    },
    {
      timeout: options?.timeoutMs ?? 10_000,
      maxWait: options?.maxWaitMs ?? 5_000,
    },
  );
}

/**
 * Steps back down to the application role, scoped to one organisation, for
 * the rest of a console transaction.
 *
 * Approving a sign-up is the one piece of console work that has to write
 * inside an organisation — it creates it. Those rows are the application
 * role's to write, under the same policy that lets signing up create its own
 * tenant, so the console does not get insert rights of its own: it records
 * its decision as itself, then calls this and creates the organisation as the
 * application role would. One transaction, so a taken address undoes the
 * decision too.
 */
export async function leaveConsoleForTenant(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<void> {
  if (tenantId.length === 0) {
    throw new Error("leaveConsoleForTenant() needs a tenant id; it was given none.");
  }
  await tx.$executeRaw`RESET ROLE`;
  await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
}
