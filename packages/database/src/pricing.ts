import type { PrismaClient } from "./generated/prisma/client";

/**
 * The website's prices, read by the application role for the public pricing
 * route — the marketing site asks it, and nobody is signed in to anything.
 * Through `app_website_pricing()`, which returns the two numbers and when they
 * last changed; changing them is the console's, as `corelearn_console`. See
 * docs/DECISIONS.md 258.
 */

export type WebsitePricingRow = {
  teamPriceCents: number;
  freeUpTo: number;
  updatedAt: Date;
};

/** The one row, or null if a database has somehow lost it. */
export async function readWebsitePricing(
  client: PrismaClient,
): Promise<WebsitePricingRow | null> {
  const rows = await client.$queryRaw<
    { team_price_cents: number; free_up_to: number; updated_at: Date }[]
  >`SELECT team_price_cents, free_up_to, updated_at FROM app_website_pricing()`;

  const row = rows[0];
  if (!row) return null;
  return {
    teamPriceCents: row.team_price_cents,
    freeUpTo: row.free_up_to,
    updatedAt: row.updated_at,
  };
}
