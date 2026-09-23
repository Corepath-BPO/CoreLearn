import type { MetadataRoute } from "next";

import { NAV_LINKS, SITE_URL } from "@/lib/site";

/**
 * The sitemap, built from the same nav list the header and footer use.
 *
 * Generating it from `NAV_LINKS` rather than a second hand-written list is
 * what stops a page being added and silently left out of the index.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return [
    { url: SITE_URL, lastModified, changeFrequency: "monthly", priority: 1 },
    ...NAV_LINKS.map((link) => ({
      url: `${SITE_URL}${link.href}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
