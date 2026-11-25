import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, STAFF_SESSION_COOKIE } from "@corelearn/contracts";

import {
  CONSOLE_ROUTE_PREFIX,
  consoleSignInPathFor,
  isConsoleHost,
  isConsolePublicPath,
} from "@/lib/console";
import { contentSecurityPolicy } from "@/lib/content-security-policy";
import { isPublicPath, signInPathFor } from "@/lib/sign-in-redirect";

/**
 * Runs before every page: a fresh CSP nonce, an early redirect to sign in,
 * and which pages this address has at all.
 *
 * The nonce is why every page of the app now renders per request. Next can
 * only put a nonce on its own scripts while rendering, and a prerendered page
 * was rendered at build time, before there was a request to take one from.
 * The root layout reads the header, which makes the whole tree dynamic — the
 * cost decision 106 avoided, now paid deliberately, because without a nonce
 * the only policy that lets the app run at all is one that also runs injected
 * script.
 *
 * The console is the other half. CoreLearn's staff work at
 * `console.<domain>`, whose pages live under `/console` in the route tree:
 * there, `/organisations` is rewritten to `/console/organisations`, and at
 * every other address `/console/…` is a 404. See lib/console.ts and
 * docs/DECISIONS.md 228.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const onConsole = isConsoleHost(request.headers.get("host"));
  const prefetch = isPrefetch(request);

  if (!onConsole) {
    // The console does not exist at an organisation's address or the front door.
    if (
      pathname === CONSOLE_ROUTE_PREFIX ||
      pathname.startsWith(`${CONSOLE_ROUTE_PREFIX}/`)
    ) {
      return new NextResponse(null, { status: 404 });
    }

    // Prefetches render nothing a browser executes, and redirecting one
    // would only prefetch the sign-in page. Left exactly as they came.
    if (prefetch) return NextResponse.next();

    /*
     * Only against the real API. The mock has no cookie to look for — the dev
     * toolbar's persona is the session — so redirecting on its absence would
     * lock every reviewer out of a laptop with no Docker.
     */
    if (apiUrl && !isPublicPath(pathname) && !request.cookies.has(SESSION_COOKIE)) {
      return NextResponse.redirect(new URL(signInPathFor(pathname, search), request.url));
    }

    return withPolicy(request, apiUrl, null);
  }

  // The prefix is the route tree's business; the address bar never shows it.
  if (
    pathname === CONSOLE_ROUTE_PREFIX ||
    pathname.startsWith(`${CONSOLE_ROUTE_PREFIX}/`)
  ) {
    const clean = pathname.slice(CONSOLE_ROUTE_PREFIX.length) || "/";
    return NextResponse.redirect(new URL(`${clean}${search}`, request.url));
  }

  if (
    !prefetch &&
    apiUrl &&
    !isConsolePublicPath(pathname) &&
    !request.cookies.has(STAFF_SESSION_COOKIE)
  ) {
    return NextResponse.redirect(
      new URL(consoleSignInPathFor(pathname, search), request.url),
    );
  }

  const target = new URL(request.url);
  target.pathname = `${CONSOLE_ROUTE_PREFIX}${pathname === "/" ? "" : pathname}`;

  // A prefetch still has to be rewritten, or it would fetch whatever an
  // organisation has at this path; it just carries no policy of its own.
  if (prefetch) return NextResponse.rewrite(target);

  return withPolicy(request, apiUrl, target);
}

function isPrefetch(request: NextRequest): boolean {
  return (
    request.headers.has("next-router-prefetch") ||
    request.headers.get("purpose") === "prefetch"
  );
}

/** The page, or the page `rewriteTo` names, under a policy with a fresh nonce. */
function withPolicy(
  request: NextRequest,
  apiUrl: string | undefined,
  rewriteTo: URL | null,
): NextResponse {
  // The docs' recipe: a UUID's worth of randomness, base64 for the header.
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy({
    nonce,
    dev: process.env.NODE_ENV === "development",
    apiUrl,
  });

  // Next reads the nonce out of the request's CSP header while it renders,
  // and the layout reads `x-nonce` for the one inline script that is ours.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  const init = { request: { headers: requestHeaders } };
  const response = rewriteTo
    ? NextResponse.rewrite(rewriteTo, init)
    : NextResponse.next(init);
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    /*
     * Pages only. Not Next's static output, and not anything with a file
     * extension — the public folder's media and icons, and the manifest,
     * which a browser fetches before anybody has signed in and which is a
     * JSON document a policy would mean nothing to.
     *
     * Not /api/ either: uploaded files are handed on to the API, which
     * decides itself who may read them — a logo has to load on the sign-in
     * page, before there is a cookie to look for.
     *
     * Prefetches are matched too, since the console's have to be rewritten;
     * `proxy` passes every other prefetch through untouched.
     */
    "/((?!_next/static|_next/image|favicon.ico|api/|.*\\.[A-Za-z0-9]+$).*)",
  ],
};
