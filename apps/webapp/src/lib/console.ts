import type { Route } from "next";
import { CONSOLE_SUBDOMAIN } from "@corelearn/contracts";

/**
 * The console's place in the webapp.
 *
 * CoreLearn's staff console is at `console.<domain>` — `console.localhost`
 * on a developer's machine — and nowhere else. Its pages live under
 * `/console` in the route tree, and the proxy maps the two onto each other:
 * at the console's address `/organisations` is served from
 * `/console/organisations`, and at any other address `/console/…` does not
 * exist. So the console's own links are written as the address bar shows
 * them, without the prefix. See docs/DECISIONS.md 228.
 */

/** The prefix the console's pages have in the route tree, and never in a URL. */
export const CONSOLE_ROUTE_PREFIX = "/console";

/**
 * Whether a Host header is the console's.
 *
 * The API decides the same thing for itself (console-host.ts there) and is
 * the one that matters: this only chooses which pages to draw.
 */
export function isConsoleHost(
  host: string | null | undefined,
  baseDomain = process.env.NEXT_PUBLIC_APP_BASE_DOMAIN ?? "corelearn.app",
): boolean {
  if (!host) return false;
  const name = host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  return (
    name === `${CONSOLE_SUBDOMAIN}.${baseDomain.trim().toLowerCase()}` ||
    name === `${CONSOLE_SUBDOMAIN}.localhost`
  );
}

/** Console pages somebody with no staff session has to be able to reach. */
const CONSOLE_PUBLIC_PREFIXES = ["/login", "/forgot-password", "/set-password"] as const;

export function isConsolePublicPath(pathname: string): boolean {
  return CONSOLE_PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** `/login`, carrying where the person was trying to go. */
export function consoleSignInPathFor(pathname: string, search: string): string {
  const destination = `${pathname}${search}`;
  return destination === "/"
    ? "/login"
    : `/login?next=${encodeURIComponent(destination)}`;
}

/** Where to go after signing in to the console, from a `next` anybody could write. */
export function consoleDestination(next: string | null | undefined): string {
  if (!next?.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return "/";
  }
  return isConsolePublicPath(next.split("?")[0] ?? "") ? "/" : next;
}

/**
 * A console link, as the address bar shows it.
 *
 * typedRoutes knows these pages as `/console/…`, which is where they are in
 * the route tree and not where anybody reaches them, so this is the one cast
 * — over a path that has to start with a slash to compile.
 */
export function consoleHref(path: `/${string}`): Route {
  return path as Route;
}
