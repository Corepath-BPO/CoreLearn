"use client";

import { useTenant } from "@corelearn/api-client";

/**
 * What to call the product in front of the people using it.
 *
 * A tenanted LMS is the organisation's, not the vendor's: somebody signing in
 * at Northwind is at Northwind, and "Welcome to CoreLearn" tells them about a
 * company they have no relationship with. So the organisation's own name is
 * the product name everywhere a name is shown.
 *
 * There is no separate product-name field. Plenty of organisations would call
 * theirs "Northwind Academy" rather than "Northwind Group", and that is a
 * second field, a second thing to keep current, and a decision nobody has
 * asked for yet. The organisation's name is the honest default until they do.
 *
 * The vendor's name is the fallback rather than a blank, because the one
 * moment it shows is before the tenant has loaded, and on the surfaces that
 * matter — a failed shell, the sign-in screen — being the product is exactly
 * what we are.
 */
export function useOrgName(): string {
  return useTenant().data?.name ?? "CoreLearn";
}
