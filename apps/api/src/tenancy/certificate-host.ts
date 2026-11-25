import { CONSOLE_SUBDOMAIN } from "@corelearn/contracts";

import { tenantSlugFromHost } from "./tenant-host.js";

/**
 * Which names the proxy in front may get an HTTPS certificate for.
 *
 * Production sits behind its server's edge proxy, a Caddy every site there
 * shares, which issues certificates on demand: the first time a browser asks
 * for a name, Caddy asks the API whether that name is one of ours before asking
 * Let's Encrypt for it (DECISIONS 223, 225).
 * Without the question, anybody pointing a hostname at the server could make
 * it request certificates for names of their choosing, until Let's Encrypt's
 * rate limits stopped it for everybody.
 *
 * Ours are the site itself (the domain, `www.`, the `app.` front door and the
 * `console.` staff console) and each organisation's subdomain. Whether that organisation exists is the
 * caller's lookup; this decides only what kind of name it is.
 */
export type CertificateHost = { kind: "site" } | { kind: "organisation"; slug: string };

export function certificateHost(
  domain: string | undefined,
  baseDomain: string,
): CertificateHost | null {
  if (!domain) return null;

  const name = domain.trim().toLowerCase().replace(/\.$/, "");
  const base = baseDomain.trim().toLowerCase();

  if (
    name === base ||
    name === `www.${base}` ||
    name === `app.${base}` ||
    name === `${CONSOLE_SUBDOMAIN}.${base}`
  ) {
    return { kind: "site" };
  }

  // tenantSlugFromHost also reads `acme.localhost`, which no certificate
  // authority will issue for; only names under the real domain get this far.
  if (!name.endsWith(`.${base}`)) return null;

  // No default organisation: a name that is not a usable subdomain is nobody's.
  const slug = tenantSlugFromHost(name, { baseDomain: base, defaultSlug: "" });
  return slug === null ? null : { kind: "organisation", slug };
}
