import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@corelearn/contracts";

import { contentSecurityPolicy } from "@/lib/content-security-policy";
import { isPublicPath, signInPathFor } from "@/lib/sign-in-redirect";

/**
 * Runs before every page: a fresh CSP nonce, and an early redirect to sign in.
 *
 * The nonce is why every page of the app now renders per request. Next can
 * only put a nonce on its own scripts while rendering, and a prerendered page
 * was rendered at build time, before there was a request to take one from.
 * The root layout reads the header, which makes the whole tree dynamic — the
 * cost decision 106 avoided, now paid deliberately, because without a nonce
 * the only policy that lets the app run at all is one that also runs injected
 * script.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  /*
   * Only against the real API. The mock has no cookie to look for — the dev
   * toolbar's persona is the session — so redirecting on its absence would
   * lock every reviewer out of a laptop with no Docker.
   */
  if (apiUrl && !isPublicPath(pathname) && !request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL(signInPathFor(pathname, search), request.url));
  }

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

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    {
      /*
       * Pages only. Not Next's static output, and not anything with a file
       * extension — the public folder's media and icons, and the manifest,
       * which a browser fetches before anybody has signed in and which is a
       * JSON document a policy would mean nothing to.
       *
       * Not /api/ either: uploaded files are handed on to the API, which
       * decides itself who may read them — a logo has to load on the sign-in
       * page, before there is a cookie to look for.
       */
      source: "/((?!_next/static|_next/image|favicon.ico|api/|.*\\.[A-Za-z0-9]+$).*)",
      // Prefetches render nothing a browser executes, and redirecting one
      // would only prefetch the sign-in page.
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
