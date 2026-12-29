import type { Route } from "next";

/**
 * Where a learner opened a course from, so its breadcrumb goes back there.
 *
 * The link says so in the address (`?from=catalog`), rather than the page
 * reading browser history: it survives a refresh, and an email or a pasted
 * link simply has none. Only the places listed here are understood, and a
 * path only by its slug, so the address can never name a destination of its
 * own. DECISIONS 318.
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

/*
 * The origin, remembered for the lessons in between.
 *
 * A lesson's "Course home" used to go to the course with nothing in the
 * address, so after course → lesson → Course home the breadcrumb fell back to
 * My learning, whichever page the learner had started from (COR-112, F2). The
 * course page remembers the place it was opened from, for this tab only, and
 * the player's links back to the course say it again in the address. The
 * address still decides; this only lets the player write it.
 */
const MEMORY_KEY = "corelearn.course-from.v1";

/** The course's address, with where it was opened from when that is known. */
export function courseHomeHref(slug: string, from: string | null): Route {
  return from !== null && courseOrigin(from) !== null
    ? courseHref(slug, from as CourseOriginKey)
    : (`/courses/${slug}` as Route);
}

/** What this tab remembers about where each course was opened from. */
export function readRememberedOrigins(raw: string | null): Record<string, string> {
  if (raw === null) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" && courseOrigin(entry[1]) !== null,
      ),
    );
  } catch {
    return {};
  }
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    // Storage switched off: the breadcrumb falls back, as it always did.
    return null;
  }
}

/** The place this tab opened the course from, or null. */
export function rememberedOrigin(slug: string): string | null {
  const store = storage();
  if (!store) return null;
  return readRememberedOrigins(store.getItem(MEMORY_KEY))[slug] ?? null;
}

/**
 * Called by the course page with its own `?from=`. A known place is kept;
 * none, or one not understood, is forgotten, so a link without one (an email,
 * a pasted address) is not given somebody else's.
 */
export function rememberOrigin(slug: string, from: string | undefined): void {
  const store = storage();
  if (!store) return;
  const remembered = readRememberedOrigins(store.getItem(MEMORY_KEY));
  if (from !== undefined && courseOrigin(from) !== null) remembered[slug] = from;
  else delete remembered[slug];
  try {
    store.setItem(MEMORY_KEY, JSON.stringify(remembered));
  } catch {
    // Full or switched off; nothing is lost but the breadcrumb's memory.
  }
}
