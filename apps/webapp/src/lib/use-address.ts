"use client";

import { ApiClientError, useTenant } from "@corelearn/api-client";

/**
 * Whose address this is: an organisation's, or the bare domain's front door.
 *
 * Asked of the API rather than worked out from the hostname here. Which hosts
 * are organisations depends on APP_BASE_DOMAIN and DEFAULT_TENANT_SLUG, which
 * are the API's settings, and a second copy of that rule in the webapp would
 * be a second place for it to go wrong. An address with no organisation is a
 * 404 — the bare domain, or a subdomain nobody has — and both get the front
 * door, which signs people in and takes them to their own. DECISIONS 212.
 *
 * Any other failure counts as an organisation's: the sign-in form there will
 * say what is wrong when it is used, which is what it did before.
 */
export function useAddress(): "pending" | "organisation" | "front-door" {
  const tenant = useTenant();

  if (tenant.isPending) return "pending";
  if (tenant.error instanceof ApiClientError && tenant.error.status === 404) {
    return "front-door";
  }
  return "organisation";
}
