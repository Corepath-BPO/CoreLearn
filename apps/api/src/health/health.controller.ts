import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";

import { Public } from "../auth/auth.decorators.js";
import { ApiException } from "../common/api-error.js";
import { PrismaService } from "../prisma/prisma.service.js";

/**
 * Liveness, for whatever is deciding whether to keep this process in rotation.
 *
 * Deliberately outside the API version prefix and outside tenant resolution —
 * a load balancer reaches this by IP or by an internal hostname, neither of
 * which belongs to an organisation. Under the tenant middleware it would 404
 * in exactly the deployments that have more than one tenant.
 *
 * It also deliberately does not touch the database. A liveness check that
 * fails when the database is briefly unreachable causes the orchestrator to
 * kill and restart every instance at once, which turns a recoverable database
 * blip into an outage. Whether the database is reachable is a readiness
 * question, and `/health/ready` answers it.
 */
/**
 * VERSION_NEUTRAL as well as excluded from the global prefix.
 *
 * Excluding it from the prefix alone is not enough: URI versioning still adds
 * its segment, so the route lands at /v1/health and the orchestrator's probe
 * of /health gets a 404. Both have to be opted out of, and the fact that they
 * are separate settings is easy to miss — which is how it was missed here
 * first time round.
 */
@Controller({ path: "health", version: VERSION_NEUTRAL })
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  live(): { status: "ok"; uptimeSeconds: number } {
    return { status: "ok", uptimeSeconds: Math.round(process.uptime()) };
  }

  /**
   * Readiness: whether this process can do its work, which means reaching the
   * database. The server's update waits for this before calling a release
   * healthy, and puts the previous release back when it never comes
   * (DECISIONS 226). Liveness alone would pass a release that cannot reach
   * its database at all.
   *
   * Not throttled: the update asks every few seconds while a release starts.
   */
  @Public()
  @SkipThrottle()
  @Get("ready")
  @HttpCode(HttpStatus.OK)
  async ready(): Promise<{ status: "ready" }> {
    try {
      await this.prisma.ping();
    } catch (error) {
      this.logger.warn(
        `Not ready: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ApiException(
        { code: "UNAVAILABLE", message: "The service cannot reach its database." },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { status: "ready" };
  }
}
