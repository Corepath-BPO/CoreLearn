import { describe, expect, it } from "vitest";

import { tenantSlugFromHost } from "./tenant-host.js";

/**
 * Which organisation a hostname belongs to.
 *
 * Worth testing carefully because the input is a Host header, which is
 * whatever the client typed, and the output decides which customer's data the
 * rest of the request can see. The failure that matters is not "wrong tenant"
 * — the lookup is parameterised and a made-up slug matches nothing — it is a
 * hostname resolving to a tenant it should not, which is what the reserved
 * list and the single-label rule are for.
 */

const options = { baseDomain: "corelearn.app", defaultSlug: "northwind" };
const strict = { baseDomain: "corelearn.app", defaultSlug: "" };

describe("reading a tenant from a hostname", () => {
  it("takes the leftmost label of a subdomain", () => {
    expect(tenantSlugFromHost("acme.corelearn.app", options)).toBe("acme");
  });

  it("ignores the port", () => {
    expect(tenantSlugFromHost("acme.corelearn.app:4000", options)).toBe("acme");
  });

  it("is case-insensitive, because hostnames are", () => {
    expect(tenantSlugFromHost("ACME.CoreLearn.App", options)).toBe("acme");
  });

  it("reads a subdomain of localhost the same way, for development", () => {
    expect(tenantSlugFromHost("corepath.localhost:3001", options)).toBe("corepath");
    expect(tenantSlugFromHost("www.localhost", options)).toBe("northwind");
    expect(tenantSlugFromHost("a.b.localhost", options)).toBe("northwind");
  });

  it("accepts a hyphenated slug", () => {
    expect(tenantSlugFromHost("northwind-group.corelearn.app", options)).toBe(
      "northwind-group",
    );
  });
});

describe("hostnames that are not a tenant", () => {
  it("falls back for localhost, which has no subdomain", () => {
    expect(tenantSlugFromHost("localhost:3001", options)).toBe("northwind");
  });

  it("falls back for the apex domain", () => {
    expect(tenantSlugFromHost("corelearn.app", options)).toBe("northwind");
  });

  it.each(["www", "api", "app", "admin", "mail", "login"])(
    "refuses the reserved subdomain %s",
    (reserved) => {
      expect(tenantSlugFromHost(`${reserved}.corelearn.app`, options)).toBe("northwind");
      // With no default configured it resolves to nothing at all, which the
      // middleware turns into a 404 rather than a tenant.
      expect(tenantSlugFromHost(`${reserved}.corelearn.app`, strict)).toBeNull();
    },
  );

  it("refuses a nested subdomain rather than taking the first label", () => {
    // `evil.acme.corelearn.app` is not "a tenant called evil inside acme". It
    // is a hostname nobody should be reaching us on, and reading any tenant
    // out of it would be inventing one.
    expect(tenantSlugFromHost("evil.acme.corelearn.app", strict)).toBeNull();
  });

  it("refuses a hostname on a different domain that merely ends similarly", () => {
    // The check is for a ".corelearn.app" suffix, so an attacker's
    // "acme.corelearn.app.evil.com" must not match — it ends with evil.com.
    expect(tenantSlugFromHost("acme.corelearn.app.evil.com", strict)).toBeNull();
    // And "notcorelearn.app" does not end with ".corelearn.app".
    expect(tenantSlugFromHost("acme.notcorelearn.app", strict)).toBeNull();
  });

  it("refuses a label that is not a valid slug", () => {
    expect(tenantSlugFromHost("has_underscore.corelearn.app", strict)).toBeNull();
    expect(tenantSlugFromHost("-leading.corelearn.app", strict)).toBeNull();
    expect(tenantSlugFromHost("trailing-.corelearn.app", strict)).toBeNull();
  });

  it("handles a missing or empty header", () => {
    expect(tenantSlugFromHost(undefined, options)).toBe("northwind");
    expect(tenantSlugFromHost("", options)).toBe("northwind");
    expect(tenantSlugFromHost(undefined, strict)).toBeNull();
  });

  it("handles an IPv6 literal without reading a tenant out of it", () => {
    expect(tenantSlugFromHost("[::1]:4000", strict)).toBeNull();
  });
});
