import { config } from "dotenv";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { assertNotPrivileged, createAppClient, createOwnerClient } from "./client";
import {
  findMemberships,
  forTenant,
  resolveTenantBySlug,
  withTenantTransaction,
} from "./tenant";
import type { PrismaClient, UserStatus } from "./generated/prisma/client";

config({ path: "../../.env" });

/**
 * Does row-level security actually isolate tenants?
 *
 * Every other test in this repo runs against code. This one runs against
 * PostgreSQL, because what is being tested is a property of PostgreSQL: that
 * a connection which has not said who it is sees nothing, and a connection
 * which has said who it is sees only that. Mocking the database here would
 * test that the mock isolates tenants, which nobody needs to know.
 *
 * It needs a running database — `docker compose up -d` and `pnpm db:seed` in
 * packages/database. Without one it fails rather than skipping: a security
 * test that quietly passes when it did not run is worse than no test, because
 * it is a green tick next to a claim nobody checked.
 */

const OWNER_URL = process.env.DATABASE_URL;
const APP_URL = process.env.APP_DATABASE_URL;

let owner: PrismaClient;
let app: PrismaClient;

/** A second organisation, created here, so "another tenant" is a real one. */
const OTHER_TENANT_ID = "tnt_rls_fixture";

beforeAll(async () => {
  if (!OWNER_URL || !APP_URL) {
    throw new Error(
      "DATABASE_URL and APP_DATABASE_URL must be set. Copy .env.example to .env.",
    );
  }

  owner = createOwnerClient({ connectionString: OWNER_URL });
  app = createAppClient({ connectionString: APP_URL });

  await owner.tenant.upsert({
    where: { id: OTHER_TENANT_ID },
    update: {},
    create: {
      id: OTHER_TENANT_ID,
      name: "Southwind Partners",
      slug: "southwind-rls-fixture",
      productName: null,
      logoUrl: null,
      markUrl: null,
      brandColor: "#2f4fb8",
      weeklyGoalMinutes: 120,
      gamificationEnabled: true,
      leaderboardsEnabled: true,
      selfEnrolmentEnabled: false,
      certificateExpiryRemindersDays: 30,
    },
  });

  await owner.user.upsert({
    where: {
      tenantId_email: { tenantId: OTHER_TENANT_ID, email: "lee@southwind.example" },
    },
    update: {},
    create: {
      tenantId: OTHER_TENANT_ID,
      email: "lee@southwind.example",
      firstName: "Lee",
      lastName: "Okonkwo",
      avatarUrl: null,
      passwordHash: null,
      role: "ADMIN",
      status: "ACTIVE",
      department: null,
      location: null,
      hireDate: null,
      reduceMotion: false,
      theme: "system",
      leaderboardOptIn: true,
      notifyCourseAssigned: true,
      notifyDueSoon: true,
      notifyOverdue: true,
      notifySubmissionGraded: true,
      notifyCertificateEarned: true,
      notifyWeeklySummary: false,
      lastActiveAt: null,
    },
  });
});

afterAll(async () => {
  await owner.tenant.deleteMany({ where: { id: OTHER_TENANT_ID } });
  await owner.$disconnect();
  await app.$disconnect();
});

describe("the connection the API runs on", () => {
  it("cannot bypass row-level security", async () => {
    // The check the API makes at startup. If this ever passes against a role
    // that can bypass RLS, every other test in this file is meaningless.
    await expect(assertNotPrivileged(app)).resolves.toBeUndefined();
  });

  it("refuses the owner role, which can", async () => {
    // The owner is the role the container creates from POSTGRES_USER, which is
    // a superuser — so it trips the check on `rolsuper` before `rolbypassrls`.
    // Either attribute is disqualifying and the message names whichever it
    // found, so this matches both rather than pinning one.
    await expect(assertNotPrivileged(owner)).rejects.toThrow(
      /superuser|bypass row-level security/,
    );

    // And it says what to do about it, because the person reading this at
    // startup is looking at an environment variable, not at this file.
    await expect(assertNotPrivileged(owner)).rejects.toThrow(/APP_DATABASE_URL/);
  });
});

describe("a query that never said which tenant it is", () => {
  it("sees no users at all", async () => {
    // Not "sees an error" — sees nothing. The policy compares tenant_id
    // against a setting that is null, and null is not a match, so the rows
    // are simply not there. Fail-closed.
    await expect(app.user.count()).resolves.toBe(0);
  });

  it("sees no courses, enrolments or certificates either", async () => {
    await expect(app.course.count()).resolves.toBe(0);
    await expect(app.enrollment.count()).resolves.toBe(0);
    await expect(app.certificate.count()).resolves.toBe(0);
  });

  it("cannot read the tenants table", async () => {
    await expect(app.tenant.count()).resolves.toBe(0);
  });
});

/**
 * Every table with a tenant_id, checked in the catalog.
 *
 * The row_level_security migration looped over the catalog once, when every
 * table already existed. A table added by a later migration — email
 * deliveries were the first — has to have its policy written again by hand,
 * and the failure if somebody forgets is silent: the new table is readable
 * across tenants and nothing errors. This is the check that makes forgetting
 * loud. See docs/DECISIONS.md 186.
 */
describe("the schema", () => {
  it("isolates every table that has a tenant_id", async () => {
    const unprotected = await owner.$queryRaw<{ table: string; problem: string }[]>`
      SELECT c.relname AS table,
             CASE
               WHEN NOT c.relrowsecurity THEN 'row-level security is off'
               WHEN NOT c.relforcerowsecurity THEN 'row-level security is not forced'
               ELSE 'no tenant_isolation policy'
             END AS problem
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND (
          NOT c.relrowsecurity
          OR NOT c.relforcerowsecurity
          OR NOT EXISTS (
            SELECT 1 FROM pg_policy p
            WHERE p.polrelid = c.oid AND p.polname = 'tenant_isolation'
          )
        )
      ORDER BY c.relname
    `;

    expect(unprotected).toEqual([]);
  });

  it("lets the application role own nothing it could read past a policy with", async () => {
    // Owners bypass row-level security unless it is forced, and forced or not
    // an owner can switch it off. The app role may own the job queue's tables
    // in `pgboss` (DECISIONS 183) and nothing in `public`.
    const owned = await owner.$queryRaw<{ name: string }[]>`
      SELECT c.relname AS name
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND pg_get_userbyid(c.relowner) = 'corelearn_app'
    `;

    expect(owned).toEqual([]);
  });
});

describe("a query scoped to a tenant", () => {
  it("sees that tenant's people", async () => {
    const northwind = await resolveTenantBySlug(app, "northwind");
    expect(northwind).not.toBeNull();

    const scoped = forTenant(app, northwind!.id);
    const count = await scoped.user.count();

    // The seeded dataset. Asserting "more than zero" rather than exactly forty
    // so this does not break every time somebody adds a person to the seed.
    expect(count).toBeGreaterThan(0);
  });

  it("does not see another tenant's people", async () => {
    const scoped = forTenant(app, OTHER_TENANT_ID);
    const users = await scoped.user.findMany();

    expect(users).toHaveLength(1);
    expect(users[0]?.email).toBe("lee@southwind.example");
  });

  it("cannot reach across tenants by asking for a known id", async () => {
    // The strongest version of the test: take a real row from one tenant and
    // ask for it by primary key from another. A WHERE clause the application
    // forgot would return it; the policy does not.
    const northwind = await resolveTenantBySlug(app, "northwind");
    const theirs = await forTenant(app, northwind!.id).user.findFirst();
    expect(theirs).not.toBeNull();

    const fromOtherTenant = await forTenant(app, OTHER_TENANT_ID).user.findUnique({
      where: { id: theirs!.id },
    });

    expect(fromOtherTenant).toBeNull();
  });

  it("cannot write a row belonging to someone else", async () => {
    // WITH CHECK, not just USING. Reading another tenant's rows is one hole;
    // writing into their data is the other, and they need separate clauses.
    const scoped = forTenant(app, OTHER_TENANT_ID);

    await expect(
      scoped.group.create({
        data: {
          tenantId: "tnt_northwind",
          name: "Smuggled in from another tenant",
          description: "",
        },
      }),
    ).rejects.toThrow();
  });
});

describe("the tenant setting", () => {
  it("does not survive into the next query on the same connection", async () => {
    // The reason set_config is transaction-local. Prisma pools connections, so
    // without `true` as the third argument a tenant set by one request would
    // still be set when the next request borrowed that connection — which is
    // the exact shape of a cross-tenant leak that only appears under load.
    const northwind = await resolveTenantBySlug(app, "northwind");
    const before = await forTenant(app, northwind!.id).user.count();
    expect(before).toBeGreaterThan(0);

    // The property that actually matters, asserted directly: the very next
    // unscoped query on that pool sees nothing, even though the one before it
    // saw forty people.
    await expect(app.user.count()).resolves.toBe(0);
  });

  it("is reported as absent once the transaction that set it has ended", async () => {
    // Worth pinning because the obvious expectation is wrong. Postgres does
    // not return NULL here after a transaction-local set — it returns the
    // empty string, because the variable is now known to the session. Both
    // mean "not set", and `current_tenant_id()` is what flattens the two so
    // the policies do not have to care which one they got.
    const northwind = await resolveTenantBySlug(app, "northwind");
    await forTenant(app, northwind!.id).user.count();

    const [row] = await app.$queryRaw<
      { raw: string | null; normalised: string | null }[]
    >`
      SELECT current_setting('app.tenant_id', true) AS raw,
             public.current_tenant_id() AS normalised
    `;

    expect(row?.raw ?? "").toBe("");
    expect(row?.normalised).toBeNull();
  });

  it("holds for every statement inside one transaction", async () => {
    const result = await withTenantTransaction(app, OTHER_TENANT_ID, async (tx) => {
      const users = await tx.user.count();
      const groups = await tx.group.count();
      return { users, groups };
    });

    expect(result.users).toBe(1);
    expect(result.groups).toBe(0);
  });
});

describe("the public certificate lookup", () => {
  it("resolves a tenant by slug without being scoped to one", async () => {
    // The bootstrap. Everything else needs a tenant; this is how the first one
    // is found, and it goes through a SECURITY DEFINER function rather than a
    // second connection that can see everything.
    const found = await resolveTenantBySlug(app, "northwind");
    expect(found?.slug).toBe("northwind");
  });

  it("returns nothing for a slug that does not exist", async () => {
    await expect(resolveTenantBySlug(app, "not-a-real-organisation")).resolves.toBeNull();
  });
});

/**
 * Signing in on the bare domain, which belongs to no organisation, starts by
 * asking which ones an address has an account at. See DECISIONS 212.
 */
describe("the memberships lookup", () => {
  /** A person at the fixture organisation, with only what the lookup reads varied. */
  const person = (tenantId: string, email: string, status: UserStatus) =>
    owner.user.create({
      data: {
        tenantId,
        email,
        firstName: "Sam",
        lastName: "Fixture",
        avatarUrl: null,
        passwordHash: null,
        role: "LEARNER",
        status,
        department: null,
        location: null,
        hireDate: null,
        reduceMotion: false,
        theme: "system",
        leaderboardOptIn: true,
        notifyCourseAssigned: true,
        notifyDueSoon: true,
        notifyOverdue: true,
        notifySubmissionGraded: true,
        notifyCertificateEarned: true,
        notifyWeeklySummary: false,
        lastActiveAt: null,
      },
      select: { id: true },
    });

  it("names the organisation and nothing about the account", async () => {
    // The columns are the security model: no user id, no hash, no role.
    await expect(findMemberships(app, "lee@southwind.example")).resolves.toEqual([
      { id: OTHER_TENANT_ID, slug: "southwind-rls-fixture", name: "Southwind Partners" },
    ]);
  });

  it("reads the address case-insensitively, as signing in does", async () => {
    const found = await findMemberships(app, "Lee@SouthWind.example");
    expect(found.map((tenant) => tenant.slug)).toEqual(["southwind-rls-fixture"]);
  });

  it("finds every organisation an address is at", async () => {
    const northwind = await resolveTenantBySlug(app, "northwind");
    const second = await person(northwind!.id, "lee@southwind.example", "ACTIVE");

    try {
      const found = await findMemberships(app, "lee@southwind.example");
      // By name: Northwind before Southwind.
      expect(found.map((tenant) => tenant.slug)).toEqual([
        "northwind",
        "southwind-rls-fixture",
      ]);
    } finally {
      await owner.user.delete({ where: { id: second.id } });
    }
  });

  it("leaves out accounts that are only invited, or deactivated", async () => {
    // Removed again afterwards: other tests count the fixture's one person.
    const invited = await person(OTHER_TENANT_ID, "invited@southwind.example", "INVITED");
    const gone = await person(OTHER_TENANT_ID, "gone@southwind.example", "DEACTIVATED");

    try {
      await expect(findMemberships(app, "invited@southwind.example")).resolves.toEqual(
        [],
      );
      await expect(findMemberships(app, "gone@southwind.example")).resolves.toEqual([]);
    } finally {
      await owner.user.deleteMany({ where: { id: { in: [invited.id, gone.id] } } });
    }
  });

  it("finds nothing for an address nobody has", async () => {
    await expect(findMemberships(app, "nobody@nowhere.example")).resolves.toEqual([]);
  });
});

describe("raw SQL on a scoped client", () => {
  it("is not reachable through forTenant, by type", () => {
    /*
     * There is no runtime assertion to make here, which is the point: the
     * guarantee is in the type. `TenantClient` omits $queryRaw and friends,
     * so the mistake below cannot be written.
     *
     *   forTenant(app, id).$queryRaw`SELECT ...`   // does not compile
     *
     * It matters because it would compile happily against a plain
     * PrismaClient and return nothing at all. The extension intercepts model
     * operations only, so a raw statement never has app.tenant_id set and
     * every policy matches zero rows — which reads as "there is no data"
     * rather than as a bug.
     */
    const scoped = forTenant(app, OTHER_TENANT_ID);
    expect("$queryRaw" in scoped).toBe(true); // still there at runtime
    // @ts-expect-error — and deliberately absent from the type.
    expect(typeof scoped.$queryRaw).toBe("function");
  });

  it("sees nothing when run unscoped, which is why the type forbids it", async () => {
    // The behaviour the type is protecting against, demonstrated directly:
    // a raw query on the underlying client has no tenant and matches no rows,
    // while the same question asked through a model returns forty.
    const northwind = await resolveTenantBySlug(app, "northwind");
    const throughModel = await forTenant(app, northwind!.id).user.count();

    const [raw] = await app.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM users`;

    expect(throughModel).toBeGreaterThan(0);
    expect(Number(raw?.n ?? -1)).toBe(0);
  });

  it("works inside withTenantTransaction, where the tenant is set", async () => {
    const rows = await withTenantTransaction(app, OTHER_TENANT_ID, async (tx) => {
      return tx.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM users`;
    });

    // The one user this fixture created, seen by raw SQL because the
    // transaction set app.tenant_id before it ran.
    expect(Number(rows[0]?.n ?? -1)).toBe(1);
  });
});
