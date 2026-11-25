import { describe, expect, it } from "vitest";

import { certificateHost } from "./certificate-host.js";

/**
 * Which names the proxy may ask Let's Encrypt for. The failure that matters is
 * saying yes to a name that is not ours: every yes is a certificate request,
 * and the rate limits it spends are the domain's, shared by everybody on it.
 */

const base = "corelearn.academy";

describe("which names may have a certificate", () => {
  it("allows the site, www, the front door and the console", () => {
    expect(certificateHost("console.corelearn.academy", base)).toEqual({ kind: "site" });
    expect(certificateHost("corelearn.academy", base)).toEqual({ kind: "site" });
    expect(certificateHost("www.corelearn.academy", base)).toEqual({ kind: "site" });
    expect(certificateHost("app.corelearn.academy", base)).toEqual({ kind: "site" });
  });

  it("names the organisation a subdomain would be", () => {
    expect(certificateHost("acme.corelearn.academy", base)).toEqual({
      kind: "organisation",
      slug: "acme",
    });
  });

  it("reads names the way DNS does: any case, with or without the final dot", () => {
    expect(certificateHost("ACME.CoreLearn.Academy.", base)).toEqual({
      kind: "organisation",
      slug: "acme",
    });
  });

  it("refuses the other reserved subdomains, which are nobody's", () => {
    expect(certificateHost("admin.corelearn.academy", base)).toBeNull();
    expect(certificateHost("api.corelearn.academy", base)).toBeNull();
  });

  it("refuses anything deeper than one label", () => {
    expect(certificateHost("a.b.corelearn.academy", base)).toBeNull();
  });

  it("refuses names that are not ours, however they end", () => {
    expect(certificateHost("evil.example", base)).toBeNull();
    expect(certificateHost("evilcorelearn.academy", base)).toBeNull();
    expect(certificateHost("acme.corelearn.academy.evil.example", base)).toBeNull();
    expect(certificateHost("acme.localhost", base)).toBeNull();
  });

  it("refuses an empty or missing name", () => {
    expect(certificateHost(undefined, base)).toBeNull();
    expect(certificateHost("", base)).toBeNull();
  });
});
