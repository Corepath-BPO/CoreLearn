import { type Prisma, type PrismaClient } from "./generated/prisma/client";

/**
 * Scoping a client to one tenant.
 *
 * The policies in the row_level_security migration all compare against a
 * connection-local variable, `app.tenant_id`. Everything here is about setting
 * that variable in the same transaction as the query it governs, because
 * anything less is a race: Prisma pools connections, and a variable set on a
 * connection outside a transaction is still set when the next request borrows
 * it.
 *
 * `set_config(..., true)` makes it transaction-local. When the transaction
 * ends the value is gone, whether it committed or rolled back.
 */

/**
 * A client that can only see one tenant's rows.
 *
 * The raw escape hatches are deliberately removed from the type, and this is
 * the most important line in the file.
 *
 * The extension below intercepts model operations — `user.findMany`,
 * `course.count` — and nothing else. A raw query issued on the same client
 * does not go through it, so `app.tenant_id` is never set for that statement
 * and the policy matches no rows. It does not leak; it silently returns
 * nothing, which is worse to debug than an error and reads at the call site
 * as though it should work.
 *
 * Removing them here turns that mistake into a compile error. Raw SQL is
 * still available, through `withTenantTransaction`, where the tenant is set
 * on the connection that will run it.
 */
export type TenantClient = Omit<
  PrismaClient,
  | "$connect"
  | "$disconnect"
  | "$on"
  | "$queryRaw"
  | "$queryRawUnsafe"
  | "$executeRaw"
  | "$executeRawUnsafe"
  | "$transaction"
  | "$extends"
>;

/**
 * Sets the tenant for the current transaction.
 *
 * Deliberately parameterised rather than interpolated. A tenant id arrives from
 * a hostname, and a hostname is attacker-controlled; the one place where a
 * tenant id meets SQL is the last place to be building a string.
 */
function setTenant(tx: Pick<PrismaClient, "$executeRaw">, tenantId: string) {
  return tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
}

/**
 * A view of the database that can only see `tenantId`.
 *
 * Every operation is wrapped in its own transaction that sets the tenant
 * first, which is what makes the guarantee hold under connection pooling. The
 * cost is one extra round trip per query.
 *
 * That cost is the reason `withTenantTransaction` exists: a request doing
 * several writes should open one transaction, not five. This is the
 * convenience for the common case of a single read.
 */
export function forTenant(client: PrismaClient, tenantId: string): TenantClient {
  if (tenantId.length === 0) {
    // An empty id would match no rows rather than every row, so this is not a
    // security hole — it is a bug that would present as "everything is empty",
    // which is a miserable thing to debug. Fail where it happened.
    throw new Error("forTenant() needs a tenant id; it was given an empty string.");
  }

  return client.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          const [, result] = await client.$transaction([
            setTenant(client, tenantId),
            query(args),
          ]);
          return result;
        },
      },
    },
  }) as unknown as TenantClient;
}

/**
 * Several statements, one transaction, one tenant.
 *
 * Use this for any unit of work that has to be atomic — enrolling a group,
 * marking a quiz and awarding the points for it, publishing a course and
 * recalculating its totals. The callback's `tx` is already scoped, so nothing
 * inside needs to remember.
 */
export async function withTenantTransaction<T>(
  client: PrismaClient,
  tenantId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { timeoutMs?: number; maxWaitMs?: number },
): Promise<T> {
  if (tenantId.length === 0) {
    throw new Error(
      "withTenantTransaction() needs a tenant id; it was given an empty string.",
    );
  }

  return client.$transaction(
    async (tx) => {
      await setTenant(tx, tenantId);
      return work(tx);
    },
    {
      timeout: options?.timeoutMs ?? 10_000,
      maxWait: options?.maxWaitMs ?? 5_000,
    },
  );
}

/**
 * The bootstrap: which organisation a hostname belongs to.
 *
 * This is the one query that runs before a tenant is known, so it cannot be
 * scoped by one. It goes through `app_resolve_tenant`, a SECURITY DEFINER
 * function that returns three columns and answers exactly one question.
 *
 * The alternative — a second connection as a role that can bypass RLS, used
 * "only here" — puts the guarantee in a convention. This puts it in the
 * database, where the application role still cannot read the tenants table.
 */
export async function resolveTenantBySlug(
  client: PrismaClient,
  slug: string,
): Promise<ResolvedTenant | null> {
  const rows = await client.$queryRaw<
    ResolvedTenant[]
  >`SELECT id, slug, name, status FROM app_resolve_tenant(${slug})`;

  return rows[0] ?? null;
}

/**
 * What a hostname resolves to. `status` is here so that a suspended
 * organisation can be refused before anything is asked inside it
 * (docs/DECISIONS.md 229).
 */
export type ResolvedTenant = {
  id: string;
  slug: string;
  name: string;
  status: "ACTIVE" | "SUSPENDED";
};

/**
 * Every organisation, for work that runs without a request.
 *
 * The scheduled reminders visit each tenant in turn, inside its own
 * `withTenantTransaction`; this is how they learn which tenants there are.
 * Through `app_list_tenants`, the SECURITY DEFINER function that returns id,
 * slug and name for every organisation that is not suspended.
 */
export async function listTenants(
  client: PrismaClient,
): Promise<{ id: string; slug: string; name: string }[]> {
  return client.$queryRaw<
    { id: string; slug: string; name: string }[]
  >`SELECT id, slug, name FROM app_list_tenants()`;
}

/**
 * The organisations an address has an active account at, for signing in on
 * the bare domain — which belongs to none of them, so cannot ask from inside
 * one.
 *
 * Through `app_find_memberships`, which returns the same three columns as
 * `app_resolve_tenant` and nothing about the accounts themselves. Whether the
 * password is right is asked afterwards, inside each organisation, under its
 * own row level security. See docs/DECISIONS.md 212.
 */
export async function findMemberships(
  client: PrismaClient,
  email: string,
): Promise<{ id: string; slug: string; name: string }[]> {
  return client.$queryRaw<
    { id: string; slug: string; name: string }[]
  >`SELECT id, slug, name FROM app_find_memberships(${email})`;
}

/** What `app_verify_certificate` returns, before it is shaped into a contract. */
export type CertificateVerificationRow = {
  learner_name: string;
  title: string;
  organization_name: string;
  issued_at: Date;
  expires_at: Date | null;
};

/**
 * Certificate verification, which is public and therefore tenant-less.
 *
 * Somebody checking a candidate's certificate has a code and nothing else —
 * no account, no organisation. The SECURITY DEFINER function returns only the
 * five fields the public page renders; there is deliberately no way to get an
 * id of any kind out of it, so a verification code cannot become a way to
 * enumerate a customer's learners.
 */
export async function verifyCertificateByCode(
  client: PrismaClient,
  code: string,
): Promise<CertificateVerificationRow | null> {
  const rows = await client.$queryRaw<CertificateVerificationRow[]>`
    SELECT learner_name, title, organization_name, issued_at, expires_at
    FROM app_verify_certificate(${code})
  `;

  return rows[0] ?? null;
}
