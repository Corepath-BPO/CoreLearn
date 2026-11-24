import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Query,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";

import { Public } from "../auth/auth.decorators.js";
import { ApiException } from "../common/api-error.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { certificateHost } from "./certificate-host.js";

/**
 * `GET /tls/ask?domain=…`: may the proxy get a certificate for this name?
 *
 * Caddy's on-demand TLS asks this, from inside the server, before requesting
 * a certificate for a name it has not seen: 200 is yes, anything else is no
 * (DECISIONS 223). Outside the /api prefix and the tenant middleware, like
 * /health, because the request comes from Caddy's own address and is about
 * somebody else's. Caddy routes only /api/* on our names to the API, so this
 * is not reachable from outside the server; even if it were, all it says is
 * whether an organisation exists, which the sign-up form's address check
 * says too.
 *
 * Not throttled: every first visit to a new organisation's address asks once,
 * and they would all arrive from the one proxy.
 */
@Controller({ path: "tls", version: VERSION_NEUTRAL })
export class TlsController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @SkipThrottle()
  @Get("ask")
  @HttpCode(HttpStatus.OK)
  async ask(@Query("domain") domain: unknown): Promise<{ allowed: true }> {
    const host = certificateHost(
      typeof domain === "string" ? domain : undefined,
      this.env.APP_BASE_DOMAIN,
    );

    if (
      host === null ||
      (host.kind === "organisation" &&
        (await this.prisma.resolveTenant(host.slug)) === null)
    ) {
      throw new ApiException(
        { code: "NOT_FOUND", message: "That name is not one of ours." },
        HttpStatus.NOT_FOUND,
      );
    }

    return { allowed: true };
  }
}
