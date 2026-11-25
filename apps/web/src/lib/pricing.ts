/**
 * What the site quotes, and how it writes it: the Team plan's price per person
 * per month, in US cents, and how many people are free. Staff set both in the
 * console; `get-pricing.ts` reads them for the server components. Plain
 * functions, so the client components can use them too. See
 * docs/DECISIONS.md 258.
 */
export type Pricing = { teamPriceCents: number; freeUpTo: number };

/** Cents as a price is written: 400 is "$4", 450 is "$4.50", 120000 is "$1,200". */
export function formatDollars(cents: number, withCents = cents % 100 !== 0): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: withCents ? 2 : 0,
    maximumFractionDigits: withCents ? 2 : 0,
  }).format(cents / 100);
}

const WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

/** A count as the copy writes it: words up to twelve, then figures ("ten", "25"). */
export function countInWords(count: number): string {
  return WORDS[count] ?? count.toLocaleString("en-US");
}

/** "one person", "ten people", "25 people". */
export function peopleInWords(count: number): string {
  return `${countInWords(count)} ${count === 1 ? "person" : "people"}`;
}
