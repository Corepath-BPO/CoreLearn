import { RESERVED_SUBDOMAINS } from "@corelearn/contracts";

/**
 * Which organisation a hostname belongs to.
 *
 * `acme.corelearn.app` is the tenant with slug `acme`. Anything without a
 * usable subdomain — `localhost:4000`, the apex, `www` — falls back to the
 * configured default, which is what makes a single-tenant installation a
 * legitimate deployment rather than a special case. With no default it is no
 * organisation at all: the bare domain's front door, which signs people in
 * outside the tenant middleware (DECISIONS 212). The names nobody may have are
 * in RESERVED_SUBDOMAINS, shared with the sign-up form.
 *
 * The returned value is only ever used as a parameter to a lookup, never
 * interpolated into anything. A Host header is whatever the client sent.
 */
export function tenantSlugFromHost(
  host: string | undefined,
  options: { baseDomain: string; defaultSlug: string },
): string | null {
  const fallback = options.defaultSlug.length > 0 ? options.defaultSlug : null;

  if (!host) return fallback;

  // Strip the port, and the brackets an IPv6 literal arrives in.
  const hostname = host
    .trim()
    .toLowerCase()
    .replace(/^\[(.+)\]:?\d*$/, "$1")
    .replace(/:\d+$/, "");

  if (hostname.length === 0) return fallback;

  /*
   * `acme.localhost` is acme too, whatever the base domain. Browsers send
   * every `*.localhost` name to this machine, so it is how a developer opens
   * one organisation or another without editing a hosts file — and nothing
   * outside the machine can reach a `.localhost` name to try it on.
   */
  const base = hostname.endsWith(".localhost")
    ? "localhost"
    : options.baseDomain.trim().toLowerCase();
  if (!hostname.endsWith(`.${base}`)) return fallback;

  const subdomain = hostname.slice(0, -(base.length + 1));

  // Only the leftmost label, and only one. `a.b.corelearn.app` is not two
  // nested tenants, it is a hostname nobody should be reaching us on.
  if (subdomain.length === 0 || subdomain.includes(".")) return fallback;

  if (RESERVED_SUBDOMAINS.has(subdomain)) return fallback;

  // The slug format the contracts define. A hostname that is not one cannot
  // match a tenant anyway, so this rejects rather than queries.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(subdomain)) return fallback;

  return subdomain;
}
