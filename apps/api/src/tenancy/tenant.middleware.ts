import { Inject, Injectable, type NestMiddleware } from "@nestjs/common";
import { type NextFunction, type Request, type Response } from "express";
import { ORGANISATION_SUSPENDED, TEACHING_VIEW, VIEW_HEADER } from "@corelearn/contracts";

import { ApiException } from "../common/api-error.js";
import { isConsoleHost } from "../console/console-host.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "./request-context.js";
import { tenantSlugFromHost } from "./tenant-host.js";

/**
 * Opens the request context, with the tenant the hostname resolves to.
 *
 * This runs before everything — before the session guard, before any
 * controller — because every other question is asked inside a tenant. A
 * session belongs to one, so a cookie issued for `acme` presented at
 * `globex.corelearn.app` finds no session rather than the wrong one: the
 * lookup is already scoped by the time it happens.
 *
 * A hostname that matches no organisation is a 404 rather than a 400. There is
 * no reason to tell whoever is scanning for subdomains which of them exist.
 */
@Injectable()
export class TenantMiddleware implements NestMiddleware {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
  ) {}

  // The response is unused — this middleware only reads a header and opens a
  // context — but NestMiddleware's signature requires the parameter.
  use(request: Request, _response: Response, next: NextFunction): void {
    /*
     * `hostname` rather than the Host header: behind the webapp's rewrite of
     * /api/v1, Host is the API's own address and the organisation's is in
     * X-Forwarded-Host, which Express reads because the app trusts one proxy
     * hop. Trusting it gives a caller nothing they could not get by typing
     * that organisation's address — sessions belong to one organisation, so a
     * borrowed host finds nobody signed in. See docs/DECISIONS.md 193.
     */
    /*
     * The console's address is nobody's organisation, default or not. Without
     * this a single-tenant installation, which sends every unrecognised host
     * to its default organisation, would answer as that organisation at
     * CoreLearn's own staff console. See docs/DECISIONS.md 228.
     */
    if (isConsoleHost(request.hostname, this.env.APP_BASE_DOMAIN)) {
      next(unknownOrganisation());
      return;
    }

    const slug = tenantSlugFromHost(request.hostname, {
      baseDomain: this.env.APP_BASE_DOMAIN,
      defaultSlug: this.env.DEFAULT_TENANT_SLUG,
    });

    if (slug === null) {
      next(unknownOrganisation());
      return;
    }

    /*
     * Promise rather than async/await, because `use` must not return a promise
     * — Express reads a returned value as an error in some middleware
     * signatures, and Nest's typing for NestMiddleware is synchronous. The
     * work is asynchronous regardless; this keeps the signature honest.
     */
    this.prisma
      .resolveTenant(slug)
      .then((tenant) => {
        if (!tenant) {
          next(unknownOrganisation());
          return;
        }

        /*
         * Suspended by CoreLearn's staff: nothing here answers, signed in or
         * not, and the one thing said is why. Refused here rather than in the
         * guard so that public routes — the sign-in page's own questions —
         * stop too. See docs/DECISIONS.md 229.
         */
        if (tenant.status === "SUSPENDED") {
          next(suspendedOrganisation());
          return;
        }

        // Everything downstream runs inside this. `session` is filled in by
        // the guard, which runs within the same context.
        const teachingView = request.header(VIEW_HEADER) === TEACHING_VIEW;
        const { id, slug: tenantSlug, name } = tenant;
        const ref = { id, slug: tenantSlug, name };
        this.context.run({ tenant: ref, session: null, teachingView }, () => {
          next();
        });
      })
      .catch((error: unknown) => {
        next(error);
      });
  }
}

function unknownOrganisation(): ApiException {
  return new ApiException(
    {
      code: "NOT_FOUND",
      message: "There is no CoreLearn organisation at this address.",
    },
    404,
  );
}

function suspendedOrganisation(): ApiException {
  return new ApiException(
    {
      code: ORGANISATION_SUSPENDED,
      message:
        "This organisation's CoreLearn is suspended. Its administrator can contact CoreLearn to restore it.",
    },
    403,
  );
}
