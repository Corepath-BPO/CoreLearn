/**
 * Where the marketing site points, and what it calls itself.
 *
 * The app lives on a different origin from the marketing site, so every
 * "Sign in" and "Start free" has to be an absolute URL. Reading it from the
 * environment means one build works in development and in production instead
 * of shipping a localhost link to the internet.
 */
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3001";

/** The site's own canonical origin, for metadata and the sitemap. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** The company behind CoreLearn, as it writes its own name. */
export const COMPANY_NAME = "CorepathBPO";

/** One inbox for everything: general, sales, procurement and security. */
export const CONTACT_EMAIL = "support@corelearn.academy";

export const signInUrl = `${APP_URL}/login`;
export const signUpUrl = `${APP_URL}/signup`;

/**
 * Pages that open at night: a dark section edge to edge at the top. On these
 * the header floats over the page instead of taking a strip above it.
 */
export const NIGHT_PAGES: ReadonlySet<string> = new Set([
  "/",
  "/features",
  "/pricing",
  "/contact",
]);

/** Marketing nav. Kept here so the header and the footer cannot disagree. */
export const NAV_LINKS = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
] as const;
