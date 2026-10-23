"use client";

import { useSearchParams } from "next/navigation";

/**
 * A list filter that lives in the address bar.
 *
 * The dashboard's cards link to filtered lists — `/admin/enrollments?status=
 * OVERDUE`, "10 enrolments overdue → See who" — and for as long as the
 * filters were component state, every one of those links opened the whole
 * list. Reading the filter from the address is what makes the link mean what
 * the card says; writing it back is what makes the address still true after
 * somebody changes the select, so a refresh or a copied link shows the same
 * rows.
 *
 * Written with `history.replaceState`, which Next's router syncs into
 * `useSearchParams` without a server round trip. Replace rather than push: a
 * filter is a view of the page, not a page, and the back button should leave
 * the list rather than step back through every select somebody touched.
 */
export function useFilterParam(
  key: string,
  allowed: readonly string[],
  /** What the screen calls "no filter". Never written to the address. */
  none: string,
): readonly [string, (next: string) => void] {
  const searchParams = useSearchParams();
  const value = readFilter(searchParams.get(key), allowed, none);

  const setValue = (next: string) => {
    const search = searchWithFilter(searchParams.toString(), key, next, none);
    window.history.replaceState(null, "", `${window.location.pathname}${search}`);
  };

  return [value, setValue] as const;
}

/**
 * The filter in the address, if it is one the screen offers.
 *
 * Anything else — a stale link, a value from an older version, somebody
 * typing — means no filter, rather than a select showing a value it has no
 * option for and a list filtered by something nobody can see.
 */
export function readFilter(
  raw: string | null,
  allowed: readonly string[],
  none: string,
): string {
  return raw !== null && allowed.includes(raw) ? raw : none;
}

/** The query string with one filter set, or removed when it is `none`. */
export function searchWithFilter(
  current: string,
  key: string,
  value: string,
  none: string,
): string {
  const params = new URLSearchParams(current);
  if (value === none) params.delete(key);
  else params.set(key, value);

  const search = params.toString();
  return search ? `?${search}` : "";
}
