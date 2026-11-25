import { Injectable } from "@nestjs/common";
import {
  ConsolePricingSchema,
  formatDollars,
  peopleCount,
  type ConsolePricing,
  type UpdateWebsitePricingRequest,
} from "@corelearn/contracts";
import { type Prisma } from "@corelearn/database";

import { notFound } from "../common/api-error.js";
import { iso } from "../common/mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AUDIT_SELECT, recordAudit, toAuditEvent } from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";

/** The one row's id; a CHECK constraint allows no other. */
const ROW = "website";
const HISTORY_LIMIT = 20;

/**
 * The website's prices, as staff set them: the Team plan's price per person
 * and how many people are free.
 *
 * As the console role, which may read the row and change its two numbers and
 * nothing else. Every change is a line in the staff record, in the same
 * transaction, saying what it was before. See docs/DECISIONS.md 258.
 */
@Injectable()
export class WebsitePricingService {
  constructor(private readonly prisma: PrismaService) {}

  get(): Promise<ConsolePricing> {
    return this.prisma.console((tx) => this.read(tx));
  }

  update(
    body: UpdateWebsitePricingRequest,
    staff: StaffContext,
  ): Promise<ConsolePricing> {
    return this.prisma.console(async (tx) => {
      // Locked, so two people saving at once each record what they replaced.
      const [before] = await tx.$queryRaw<
        { team_price_cents: number; free_up_to: number }[]
      >`SELECT team_price_cents, free_up_to FROM website_pricing WHERE id = ${ROW} FOR UPDATE`;
      if (!before) throw notFound("The website's price list");

      const changes: string[] = [];
      if (before.team_price_cents !== body.teamPriceCents) {
        changes.push(
          `the Team price from ${formatDollars(before.team_price_cents)} to ${formatDollars(body.teamPriceCents)}`,
        );
      }
      if (before.free_up_to !== body.freeUpTo) {
        changes.push(
          `the free plan from ${peopleCount(before.free_up_to)} to ${peopleCount(body.freeUpTo)}`,
        );
      }

      // Saving what is already there changes nothing, so it records nothing.
      if (changes.length > 0) {
        await tx.websitePricing.update({
          where: { id: ROW },
          data: { teamPriceCents: body.teamPriceCents, freeUpTo: body.freeUpTo },
        });
        await recordAudit(tx, staff, {
          action: "pricing.update",
          targetType: "pricing",
          targetId: ROW,
          summary: `Changed ${changes.join(" and ")}`,
        });
      }

      return this.read(tx);
    });
  }

  private async read(tx: Prisma.TransactionClient): Promise<ConsolePricing> {
    const [row, history] = await Promise.all([
      tx.websitePricing.findUnique({
        where: { id: ROW },
        select: { teamPriceCents: true, freeUpTo: true, updatedAt: true },
      }),
      tx.staffAuditEvent.findMany({
        where: { targetType: "pricing" },
        select: AUDIT_SELECT,
        orderBy: { createdAt: "desc" },
        take: HISTORY_LIMIT,
      }),
    ]);
    if (!row) throw notFound("The website's price list");

    return ConsolePricingSchema.parse({
      pricing: { ...row, updatedAt: iso(row.updatedAt) },
      history: history.map(toAuditEvent),
    });
  }
}
