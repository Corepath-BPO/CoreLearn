import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

/**
 * Building a Prisma client, Prisma 7 style.
 *
 * Version 7 removed the bundled Rust query engine, so a driver adapter is no
 * longer an optimisation you opt into — it is how the client talks to
 * Postgres at all. The connection string is passed here rather than read from
 * schema.prisma, which no longer carries one.
 *
 * Which connection string matters enormously. See `createAppClient` below.
 */

export type PrismaClientOptions = {
  connectionString: string;
  /** Logs every statement. Useful when a policy is filtering more than expected. */
  logQueries?: boolean;
  /**
   * Upper bound on pooled connections. Every request that touches the database
   * holds one for the length of a transaction, and the tenant-scoped client
   * opens a transaction per operation — so this wants to be comfortably above
   * peak concurrency, and comfortably below Postgres's max_connections divided
   * by the number of API instances.
   */
  maxConnections?: number;
};

function buildClient(options: PrismaClientOptions): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: options.connectionString,
    max: options.maxConnections ?? 10,
  });

  return new PrismaClient({
    adapter,
    log: options.logQueries ? ["query", "warn", "error"] : ["warn", "error"],
  });
}

/**
 * The client the API runs on.
 *
 * Expects a connection string for `corelearn_app`: a role that owns no tables
 * and cannot bypass row-level security. Pointing this at the owner role would
 * still work — every query would succeed, every test would pass, and tenant
 * isolation would be silently gone, because Postgres lets a table's owner read
 * straight past that table's policies.
 *
 * That failure is invisible, so it is checked rather than trusted: see
 * `assertNotPrivileged`, which the API calls at startup.
 */
export function createAppClient(options: PrismaClientOptions): PrismaClient {
  return buildClient(options);
}

/**
 * A client for migrations, seeding and tests that need to set a scene across
 * several tenants. Expects the owner connection string, and therefore sees
 * everything.
 *
 * Nothing that serves a request may use this.
 */
export function createOwnerClient(options: PrismaClientOptions): PrismaClient {
  return buildClient(options);
}

/**
 * Fails startup if the application is connected as a role that can see past
 * row-level security.
 *
 * This is the one check that cannot be replaced by a test, because what it
 * verifies is a property of the deployed environment rather than of the code:
 * the code is identical whether APP_DATABASE_URL points at the app role or at
 * the owner. A misconfigured environment variable is a cross-tenant data leak
 * with no other symptom — no error, no slow query, nothing in a log.
 *
 * So the API refuses to start instead.
 */
export async function assertNotPrivileged(client: PrismaClient): Promise<void> {
  const rows = await client.$queryRaw<
    { rolsuper: boolean; rolbypassrls: boolean; current_role: string }[]
  >`
    SELECT rolsuper, rolbypassrls, rolname AS current_role
    FROM pg_roles
    WHERE rolname = current_user
  `;

  const role = rows[0];

  if (!role) {
    throw new Error(
      "Could not determine the database role this connection is using, so it " +
        "cannot be shown to be subject to row-level security. Refusing to start.",
    );
  }

  if (role.rolsuper || role.rolbypassrls) {
    throw new Error(
      `The API is connected to Postgres as "${role.current_role}", which ` +
        `${role.rolsuper ? "is a superuser" : "can bypass row-level security"}. ` +
        "Every tenant isolation policy would be ignored for this connection. " +
        "Point APP_DATABASE_URL at the unprivileged application role " +
        "(corelearn_app) rather than the owner role.",
    );
  }
}
