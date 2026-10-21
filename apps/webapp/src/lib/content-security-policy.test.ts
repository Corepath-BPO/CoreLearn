// @vitest-environment node
import { describe, expect, it } from "vitest";

import { contentSecurityPolicy } from "./content-security-policy";

/**
 * The policy as a browser reads it: one directive at a time.
 *
 * Most of what matters here is what is *absent*. A CSP that quietly gained
 * `'unsafe-inline'` on scripts would still be a CSP, every page would still
 * load, and the one attack it exists for would run.
 */

function parse(policy: string): Map<string, string[]> {
  return new Map(
    policy.split("; ").map((directive) => {
      const [name = "", ...values] = directive.split(" ");
      return [name, values];
    }),
  );
}

const production = parse(contentSecurityPolicy({ nonce: "abc123", dev: false }));
const development = parse(contentSecurityPolicy({ nonce: "abc123", dev: true }));

describe("scripts", () => {
  it("run by nonce, and load their own chunks", () => {
    expect(production.get("script-src")).toEqual([
      "'self'",
      "'nonce-abc123'",
      "'strict-dynamic'",
    ]);
  });

  it("never run inline without one", () => {
    // The attack is an inline handler in stored HTML. This is the line.
    for (const policy of [production, development]) {
      expect(policy.get("script-src")).not.toContain("'unsafe-inline'");
      expect(policy.get("default-src")).not.toContain("'unsafe-inline'");
    }
  });

  it("only evaluate strings in development, where React needs to", () => {
    expect(production.get("script-src")).not.toContain("'unsafe-eval'");
    expect(development.get("script-src")).toContain("'unsafe-eval'");
  });
});

describe("everything else", () => {
  it("embeds no plugins and cannot be framed", () => {
    expect(production.get("object-src")).toEqual(["'none'"]);
    expect(production.get("frame-ancestors")).toEqual(["'none'"]);
    expect(production.get("base-uri")).toEqual(["'none'"]);
  });

  it("lets the HLS and PDF workers start", () => {
    expect(production.get("worker-src")).toEqual(["'self'", "blob:"]);
  });

  it("upgrades insecure requests in production only", () => {
    expect(production.has("upgrade-insecure-requests")).toBe(true);
    // In development the API is http://localhost:4000, and an upgrade would
    // send every request to a port with no TLS on it.
    expect(development.has("upgrade-insecure-requests")).toBe(false);
  });
});

describe("the API", () => {
  it("is allowed to be talked to, on its own origin", () => {
    const policy = parse(
      contentSecurityPolicy({
        nonce: "n",
        dev: true,
        apiUrl: "http://localhost:4000/api/v1",
      }),
    );

    expect(policy.get("connect-src")).toContain("http://localhost:4000");
  });

  it("is simply left out on the mock, or when the address is nonsense", () => {
    for (const apiUrl of [undefined, "", "not a url"]) {
      const policy = parse(contentSecurityPolicy({ nonce: "n", dev: false, apiUrl }));
      expect(policy.get("connect-src")).toEqual(["'self'", "https:"]);
    }
  });
});
