import { Inject, Injectable } from "@nestjs/common";
import { type Request } from "express";
import {
  type ForgotPasswordRequest,
  type FrontDoorOrganisation,
  type FrontDoorSignIn,
  type FrontDoorSignInRequest,
} from "@corelearn/contracts";

import { unauthenticated } from "../common/api-error.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { appUrlFor } from "../notify/links.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext, type TenantRef } from "../tenancy/request-context.js";
import { AuthService, clientAddress } from "./auth.service.js";
import { SignInFailures } from "./sign-in-failures.js";

/**
 * How many passwords a sign-in on the bare domain checks, at least.
 *
 * One check per organisation the address is at would make the response time
 * a count of them. Making up the difference to this keeps none, one and two —
 * nearly everybody — indistinguishable; somebody at four organisations takes
 * longer, which says only that they are at more than three.
 */
const CHECKS_AT_LEAST = 3;

/**
 * Signing in on the bare domain, which belongs to no organisation.
 *
 * The password is checked at each organisation the address has an active
 * account at, each inside that organisation's own context, exactly as signing
 * in at its address would check it. The answer names only the organisations
 * the password opened, so it tells nobody anything that trying the password
 * at each address would not; an address with no account, or a wrong password,
 * gets the same 401 as anywhere else.
 *
 * Going on is a handoff: a one-time token, made inside the organisation, that
 * its own address trades for a session — the cookie being that address's to
 * set. Outside the tenant middleware, like signing up. See DECISIONS 212.
 */
@Injectable()
export class FrontDoorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly auth: AuthService,
    private readonly failures: SignInFailures,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async signIn(
    input: FrontDoorSignInRequest,
    request: Request,
  ): Promise<FrontDoorSignIn> {
    const credentials = { email: input.email.toLowerCase(), password: input.password };
    // The same counts as signing in at an organisation's address, so the
    // front door is not ten more tries per email, or seventy-five more per
    // client address (DECISIONS 290, 310).
    const attempt = this.failures.attempt(credentials.email, clientAddress(request));
    const memberships = await this.prisma.findMemberships(credentials.email);

    // One at a time, so the time taken is the sum of the checks and the
    // padding below can make it up to a fixed number.
    const opened: { tenant: TenantRef; userId: string }[] = [];
    for (const tenant of memberships) {
      const userId = await this.inside(tenant, () =>
        this.auth.checkPassword(credentials),
      );
      if (userId) opened.push({ tenant, userId });
    }
    for (let checks = memberships.length; checks < CHECKS_AT_LEAST; checks += 1) {
      await this.auth.checkNothing(credentials.password);
    }
    if (opened.length > 0) this.failures.succeeded(attempt);

    // A choice already made is honoured only among what this password opens.
    const offered =
      input.organisation === undefined
        ? opened
        : opened.filter(({ tenant }) => tenant.slug === input.organisation);

    const [only, ...others] = offered;
    if (!only) throw unauthenticated();

    if (others.length > 0) {
      return {
        kind: "choose",
        organisations: offered.map(({ tenant }) => this.describe(tenant)),
      };
    }

    const token = await this.inside(only.tenant, () => this.auth.handOff(only.userId));
    return { kind: "continue", organisation: this.describe(only.tenant), token };
  }

  /**
   * A forgotten password, from somebody who may not know their organisation's
   * address either.
   *
   * Each organisation the address is at sends its own reset email — its name,
   * its colours, a link to its own address — through the same flow as asking
   * there. Always the same answer, so it says nothing about the address.
   */
  async forgotPassword(input: ForgotPasswordRequest): Promise<void> {
    const memberships = await this.prisma.findMemberships(input.email.toLowerCase());

    for (const tenant of memberships) {
      await this.inside(tenant, () => this.auth.forgotPassword(input));
    }
  }

  /** Work done as though the request had arrived at this organisation's address. */
  private inside<T>(tenant: TenantRef, work: () => Promise<T>): Promise<T> {
    return this.context.run({ tenant, session: null }, work);
  }

  private describe(tenant: TenantRef): FrontDoorOrganisation {
    return {
      slug: tenant.slug,
      name: tenant.name,
      url: appUrlFor(this.env, tenant.slug),
    };
  }
}
