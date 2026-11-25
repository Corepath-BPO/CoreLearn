import { Controller, Get } from "@nestjs/common";
import { WebsitePricingSchema, type WebsitePricing } from "@corelearn/contracts";

import { Public } from "../auth/auth.decorators.js";
import { notFound } from "../common/api-error.js";
import { iso } from "../common/mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";

/**
 * `GET /api/v1/pricing`: what the marketing website quotes.
 *
 * The site's server asks this when it rebuilds a page that shows a price, at
 * most once a minute per page (DECISIONS 258). Public and outside the tenant
 * middleware, like signing up: the asker is the website, which is nobody's
 * organisation, and the answer is printed on a public page anyway. Changing it
 * is the console's, at `/api/v1/console/pricing`.
 */
@Public()
@Controller({ path: "pricing", version: "1" })
export class PricingController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(): Promise<WebsitePricing> {
    const row = await this.prisma.websitePricing();
    if (!row) throw notFound("The website's price list");
    return WebsitePricingSchema.parse({
      teamPriceCents: row.teamPriceCents,
      freeUpTo: row.freeUpTo,
      updatedAt: iso(row.updatedAt),
    });
  }
}
