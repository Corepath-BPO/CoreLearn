"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { useProductName } from "@/lib/use-product-name";

/**
 * Puts the organisation's name in the browser tab.
 *
 * The tab is the one piece of white-labelling that cannot be done where it
 * belongs. Titles come from Next's `metadata`, which is evaluated on the
 * server, and in phase 1 the tenant lives in the browser — so the server has
 * no idea whose product it is rendering. Phase 2 reads the tenant from the
 * request and this goes away, along with the brand script in the layout.
 *
 * Watched rather than set once. The title belongs to Next: it writes it on
 * every navigation, and on the first load it can write it again *after* this
 * effect has run — hydration finishing later than the tenant request is
 * enough to undo the substitution and leave it undone, because nothing
 * re-renders afterwards to try again. An observer is the only version of this
 * that is not a race, and it cost a failing test to find out.
 *
 * The substitution is deliberately narrow: it knows the exact suffix the root
 * layout's template produces and rewrites only that. Appending instead would
 * double up on the second navigation, and rewriting anything that merely
 * contains the vendor's name would eventually catch a course called something
 * unfortunate. It is also idempotent, which is what stops the observer
 * retriggering itself forever.
 */

/** The name in `metadata.title`. Change both together. */
const VENDOR = "CoreLearn";

export function DocumentTitle() {
  const pathname = usePathname();
  const productName = useProductName();

  useEffect(() => {
    if (productName === VENDOR) return;
    // Signing up is the vendor's page: whichever organisation the address
    // happens to resolve to is not the one being created.
    if (pathname === "/signup" || pathname.startsWith("/signup/")) return;

    const suffix = ` · ${VENDOR}`;

    function rebrand() {
      const current = document.title;
      if (current === VENDOR) document.title = productName;
      else if (current.endsWith(suffix)) {
        document.title = current.slice(0, -VENDOR.length) + productName;
      }
    }

    rebrand();

    // The whole head, because React replaces the <title> element rather than
    // editing the text inside it.
    const observer = new MutationObserver(rebrand);
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
    };
  }, [pathname, productName]);

  return null;
}
