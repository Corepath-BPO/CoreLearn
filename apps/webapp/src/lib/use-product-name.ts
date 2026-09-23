"use client";

import { useTenant } from "@corelearn/api-client";

/**
 * What to call the product in front of the people using it.
 *
 * A tenanted LMS is the organisation's, not the vendor's: somebody signing in
 * at Northwind is at Northwind, and "Welcome to CoreLearn" tells them about a
 * company they have no relationship with.
 *
 * Three steps, narrowest first. An organisation that has named its platform
 * gets that name — plenty call theirs "Northwind Academy" rather than
 * "Northwind Group", and a learner who has only ever heard "the Academy"
 * should not have to work out that they are in the right place. Failing that,
 * the organisation's own name. Failing that, ours, which only shows before
 * the tenant has loaded: on a failed shell, "CoreLearn could not load" is the
 * truthful thing to say, because the tenant is exactly what we failed to
 * fetch.
 *
 * Deliberately not the name on a certificate. That is `tenant.name`, the
 * organisation itself, and it stays that way wherever the legal entity is
 * what matters — an auditor checking an award against Companies House will
 * not find "Northwind Academy" there.
 */
export function useProductName(): string {
  const tenant = useTenant().data;
  return tenant?.productName ?? tenant?.name ?? "CoreLearn";
}
