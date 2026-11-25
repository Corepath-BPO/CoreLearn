import { type Pricing } from "@/lib/pricing";

/**
 * The prices, asked of the API from the server — never the browser — when a
 * page that shows one is built. Only server components call this; the client
 * components are handed the numbers.
 *
 * Each such page is regenerated at most once a minute (`export const
 * revalidate = 60`, which Next needs as a literal on the page itself), so a
 * change in the console shows on the site within about a minute. See
 * docs/DECISIONS.md 258.
 *
 * `API_URL` is the API's `/api/v1` as this server reaches it — in production
 * the internal name, `http://corelearn-api:4000/api/v1`. It is read at run time,
 * not baked into the build: the image is built where no API is running.
 */

/** What the site says when there is no API to ask: while building, and in development. */
export const FALLBACK_PRICING: Pricing = { teamPriceCents: 400, freeUpTo: 10 };

function apiUrl(): string | undefined {
  const configured = process.env.API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return process.env.NODE_ENV === "development"
    ? "http://localhost:4000/api/v1"
    : undefined;
}

export async function getPricing(): Promise<Pricing> {
  const base = apiUrl();
  if (!base) return FALLBACK_PRICING;

  try {
    const response = await fetch(`${base}/pricing`, { next: { revalidate: 60 } });
    if (!response.ok) {
      throw new Error(
        `The API answered ${String(response.status)} when asked for the prices.`,
      );
    }
    return parsePricing(await response.json());
  } catch (error) {
    // Building, or developing without the API running: the old prices will do.
    if (
      process.env.NEXT_PHASE === "phase-production-build" ||
      process.env.NODE_ENV !== "production"
    ) {
      return FALLBACK_PRICING;
    }
    // Serving: fail the regeneration instead. Next then keeps showing the last
    // page it made, with the last prices it read, rather than putting the old
    // defaults back over whatever staff set.
    throw error;
  }
}

function parsePricing(body: unknown): Pricing {
  const value = body as Partial<Record<keyof Pricing, unknown>> | null;
  const cents = value?.teamPriceCents;
  const free = value?.freeUpTo;
  if (
    typeof cents !== "number" ||
    !Number.isInteger(cents) ||
    cents < 1 ||
    typeof free !== "number" ||
    !Number.isInteger(free) ||
    free < 1
  ) {
    throw new Error("The API's prices were not in the shape the site expects.");
  }
  return { teamPriceCents: cents, freeUpTo: free };
}
