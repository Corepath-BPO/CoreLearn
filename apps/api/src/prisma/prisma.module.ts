import { Global, Module } from "@nestjs/common";

import { RequestContext } from "../tenancy/request-context.js";
import { PrismaService } from "./prisma.service.js";

/**
 * Global, because the alternative is every feature module importing it and
 * one of them eventually not doing so — at which point somebody reaches for
 * `new PrismaClient()` and the tenant scoping is gone.
 *
 * RequestContext lives here rather than in a tenancy module because
 * PrismaService cannot function without it: the two are the same idea seen
 * from two sides, and separating them would only create an import order in
 * which one can exist without the other.
 */
@Global()
@Module({
  providers: [RequestContext, PrismaService],
  exports: [RequestContext, PrismaService],
})
export class PrismaModule {}
