import { CONSOLE_SUBDOMAIN } from "@corelearn/contracts";

import { type Env } from "../config/env.js";
import { appUrlFor } from "../notify/links.js";

/**
 * Whether a request arrived at the console's own address.
 *
 * `console.<domain>` in production and `console.localhost` on a developer's
 * machine, as `acme.localhost` is acme. The console's routes answer nowhere
 * else: its cookie is set for that host alone, and an organisation's address
 * should not so much as admit the console exists.
 */
export function isConsoleHost(hostname: string | undefined, baseDomain: string): boolean {
  if (!hostname) return false;

  const name = hostname.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

  return (
    name === `${CONSOLE_SUBDOMAIN}.${baseDomain.trim().toLowerCase()}` ||
    name === `${CONSOLE_SUBDOMAIN}.localhost`
  );
}

/** The console's origin, for the links in the emails staff get. */
export function consoleUrl(env: Pick<Env, "WEBAPP_URL">): string {
  return appUrlFor(env, CONSOLE_SUBDOMAIN);
}
