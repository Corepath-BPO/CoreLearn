import type { Route } from "next";

/**
 * Where a learner opened a course from, so its breadcrumb goes back there.
 *
 * The link says so in the address (`?from=catalog`), rather than the page
 * reading browser history: it survives a refresh, and an email or a pasted
 * link simply has none. Only the places listed here are understood, and a
 * path only by its slug, so the address can never name a destination of its
 * own. DECISIONS 320.
 */
const PLACES = {
  home: { href: "/", label: "Home" },
  learning: { href: "/learning", label: "My learning" },
  catalog: { href: "/catalog", label: "Catalog" },
  notes: { href: "/notes", label: "Notes" },
} as const satisfies Record<string, CourseOrigin>;

export type CourseOrigin = { href: Route; label: string };
export type CourseOriginKey = keyof typeof PLACES | `path:${string}`;

const PATH = /^path:([a-z0-9-]+)$/;

/** A course page's address, saying where the link to it was. */
export function courseHref(slug: string, from: CourseOriginKey): Route {
  return `/courses/${slug}?from=${from}` as Route;
}

/** The place `?from=` names, or null for none or one we do not know. */
export function courseOrigin(from: string | undefined): CourseOrigin | null {
  if (from === undefined) return null;
  if (Object.hasOwn(PLACES, from)) return PLACES[from as keyof typeof PLACES];
  const path = PATH.exec(from)?.[1];
  return path ? { href: `/paths/${path}` as Route, label: "Learning path" } : null;
}

/** With nothing in the address: where this course is listed for them. */
export function defaultOrigin(listedInCatalogOnly: boolean): CourseOrigin {
  return listedInCatalogOnly ? PLACES.catalog : PLACES.learning;
}
