"use client";

import { usePathname } from "next/navigation";

/**
 * "There is nothing at /my-learning." on the 404 page, so a typo can be seen
 * for what it is. Client-side because a not-found page is given no props, and
 * the address is only to hand through the router.
 */
export function MissingAddress() {
  const pathname = usePathname();
  if (!pathname || pathname === "/") return null;

  return (
    <>
      There is nothing at{" "}
      <span className="font-medium break-all text-foreground">{pathname}</span>.
    </>
  );
}
