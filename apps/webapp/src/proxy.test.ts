// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  getRedirectUrl,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";

import { config, proxy } from "./proxy";

/**
 * The proxy end to end, short of a browser.
 *
 * Two things can go wrong silently. The matcher can stop covering a page —
 * the Next docs warn that a matcher edit removes coverage without an error —
 * and that page is then served with no policy at all. And the redirect can
 * fire on the mock, where there is never a cookie, and lock every reviewer
 * out of the app.
 */

const API = "http://localhost:4000/api/v1";

afterEach(() => {
  vi.unstubAllEnvs();
});

function request(path: string, cookies: Record<string, string> = {}): NextRequest {
  const req = new NextRequest(new URL(path, "http://localhost:3001"));
  for (const [name, value] of Object.entries(cookies)) req.cookies.set(name, value);
  return req;
}

describe("what it runs on", () => {
  it.each(["/", "/learning", "/admin/users/usr_001", "/login", "/verify/NW-5HD1-9R6T"])(
    "every page, including %s",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    },
  );

  it.each([
    "/_next/static/chunks/main.js",
    "/_next/image?url=x",
    "/favicon.ico",
    "/media/sample-guide.pdf",
    "/icon-192.png",
    "/manifest.webmanifest",
    // An uploaded file, passed through to the API — a logo before sign-in.
    "/api/v1/files/0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b",
  ])("not %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });

  it("not a prefetch", () => {
    expect(
      unstable_doesMiddlewareMatch({
        config,
        url: "/admin",
        headers: { "next-router-prefetch": "1" },
      }),
    ).toBe(false);
  });
});

describe("the policy", () => {
  it("goes on the response, with a nonce that changes every time", () => {
    const first = proxy(request("/learning")).headers.get("Content-Security-Policy");
    const second = proxy(request("/learning")).headers.get("Content-Security-Policy");

    expect(first).toMatch(
      /script-src 'self' 'nonce-[A-Za-z0-9+/=]{20,}' 'strict-dynamic'/,
    );
    expect(first).not.toBe(second);
  });
});

describe("against the real API", () => {
  it("sends somebody with no session to sign in, and back afterwards", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", API);

    expect(getRedirectUrl(proxy(request("/admin/users?status=INVITED")))).toBe(
      "http://localhost:3001/login?next=%2Fadmin%2Fusers%3Fstatus%3DINVITED",
    );
  });

  it("lets somebody with a session cookie through", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", API);

    // Present, not valid: the proxy cannot check the signature and does not
    // try. An expired cookie is the API's to refuse.
    const response = proxy(request("/admin", { "corelearn.sid": "s:anything" }));
    expect(getRedirectUrl(response)).toBeNull();
  });

  it("leaves the pages a stranger needs alone", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", API);

    for (const path of ["/login", "/reset-password", "/invite/tok_1", "/verify/NW-1"]) {
      expect(getRedirectUrl(proxy(request(path))), path).toBeNull();
    }
  });
});

describe("on the mock", () => {
  it("never redirects, because there is never a cookie", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");

    expect(getRedirectUrl(proxy(request("/admin")))).toBeNull();
  });
});
