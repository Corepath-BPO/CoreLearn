import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from "@nestjs/common";
import {
  assertNotPrivileged,
  confirmSignupRequest,
  createAppClient,
  createSignupRequest,
  findMemberships,
  forTenant,
  listTenants,
  readWebsitePricing,
  resolveTenantBySlug,
  verifyCertificateByCode,
  withConsoleTransaction,
  withTenantTransaction,
  type CertificateVerificationRow,
  type ConfirmedSignupRequest,
  type NewSignupRequest,
  type PrismaClient,
  type ResolvedTenant,
  type TenantClient,
  type WebsitePricingRow,
} from "@corelearn/database";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { RequestContext } from "../tenancy/request-context.js";

/**
 * The database, as the rest of the API sees it.
 *
 * There is deliberately no way to get an unscoped client out of this. The
 * property services reach for is `scoped`, which reads the tenant from the
 * request context and hands back a client that physically cannot see anyone
 * else's rows — the policy is in PostgreSQL, so this is a convenience over a
 * guarantee rather than the guarantee itself.
 *
 * The genuinely tenant-less operations are named methods with their own
 * justification, and they go through SECURITY DEFINER functions that return
 * fixed columns. Adding another should feel like a decision.
 */
@Injectable()
export class PrismaService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(PrismaService.name);
  private readonly client: PrismaClient;

  constructor(
    @Inject(ENV) env: Env,
    private readonly context: RequestContext,
  ) {
    this.client = createAppClient({
      connectionString: env.APP_DATABASE_URL,
      logQueries: env.NODE_ENV === "development" && process.env.LOG_SQL === "true",
    });
  }

  async onModuleInit(): Promise<void> {
    /*
     * The check that cannot be a test, because what it verifies is a property
     * of the environment rather than of the code: pointing APP_DATABASE_URL at
     * the owner role produces no error, no failing test and no log line —
     * only the silent disappearance of tenant isolation.
     *
     * So it is checked here, on the way up, and the API does not start.
     */
    await assertNotPrivileged(this.client);
    this.logger.log("Database connection verified as subject to row-level security");
  }

  async onApplicationShutdown(): Promise<void> {
    await this.client.$disconnect();
  }

  /**
   * A view of the database limited to the tenant this request is for.
   *
   * Each operation runs in its own transaction that sets `app.tenant_id`
   * first. For several statements that must be atomic, use `transaction`.
   */
  get scoped(): TenantClient {
    return forTenant(this.client, this.context.tenantId());
  }

  /** Several statements, one transaction, one tenant. */
  transaction<T>(
    work: Parameters<typeof withTenantTransaction<T>>[2],
    options?: Parameters<typeof withTenantTransaction<T>>[3],
  ): Promise<T> {
    return withTenantTransaction(this.client, this.context.tenantId(), work, options);
  }

  /**
   * The bootstrap. Which organisation a hostname belongs to — the one question
   * that by definition cannot be asked from inside a tenant.
   */
  resolveTenant(slug: string): Promise<ResolvedTenant | null> {
    return resolveTenantBySlug(this.client, slug);
  }

  /**
   * Certificate verification, which is a public page. The visitor has a code
   * and nothing else: no account, no organisation, no session.
   */
  verifyCertificate(code: string): Promise<CertificateVerificationRow | null> {
    return verifyCertificateByCode(this.client, code);
  }

  /**
   * A request for a new organisation, which belongs to none yet. Through
   * `app_create_signup_request`; see docs/DECISIONS.md 194.
   */
  createSignupRequest(request: NewSignupRequest): Promise<void> {
    return createSignupRequest(this.client, request);
  }

  /**
   * Marks a sign-up request's email confirmed, by the token in its link.
   * Through `app_confirm_signup_request`, which hands back what the page then
   * says and nothing an account could be made from; see docs/DECISIONS.md 230.
   */
  confirmSignupRequest(tokenHash: string): Promise<ConfirmedSignupRequest | null> {
    return confirmSignupRequest(this.client, tokenHash);
  }

  /**
   * One transaction as the console role, for CoreLearn's own staff.
   *
   * The only way anything in the API reads a staff table or looks across
   * organisations. Only the console's services call it, and every one of
   * their routes is behind the staff guard; a request inside an organisation
   * has no path here. See docs/DECISIONS.md 228.
   */
  console<T>(
    work: Parameters<typeof withConsoleTransaction<T>>[1],
    options?: Parameters<typeof withConsoleTransaction<T>>[2],
  ): Promise<T> {
    return withConsoleTransaction(this.client, work, options);
  }

  /**
   * One transaction scoped to an organisation that does not exist yet — the
   * one in which it is created.
   *
   * The application role may insert a tenant row only when `app.tenant_id`
   * is that row's own id, which is exactly what this sets; so the one way to
   * create an organisation is to name it first, and a request cannot create
   * one on another's behalf. Signing up is the only caller.
   */
  createOrganisation<T>(
    tenantId: string,
    work: Parameters<typeof withTenantTransaction<T>>[2],
  ): Promise<T> {
    return withTenantTransaction(this.client, tenantId, work, { timeoutMs: 30_000 });
  }

  /**
   * Whether the database answers, for the readiness check. It reads no row of
   * any organisation's, so it needs no tenant.
   */
  async ping(): Promise<void> {
    await this.client.$queryRaw`SELECT 1`;
  }

  /**
   * What the marketing website quotes, for the public pricing route. It
   * belongs to no organisation and is no secret; it is read through
   * `app_website_pricing()`, and only the console can change it. See
   * docs/DECISIONS.md 258.
   */
  websitePricing(): Promise<WebsitePricingRow | null> {
    return readWebsitePricing(this.client);
  }

  /** Every organisation, for the scheduled jobs. See `listTenants`. */
  listTenants(): Promise<{ id: string; slug: string; name: string }[]> {
    return listTenants(this.client);
  }

  /**
   * The organisations an address has an active account at, for signing in on
   * the bare domain, which belongs to none of them. Names only: the password
   * is checked inside each one, scoped as usual. See docs/DECISIONS.md 212.
   */
  findMemberships(email: string): Promise<{ id: string; slug: string; name: string }[]> {
    return findMemberships(this.client, email);
  }
}
