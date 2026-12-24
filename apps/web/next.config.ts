import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@corelearn/ui"],
  typedRoutes: true,
  /*
   * No image optimiser. Nothing here uses next/image, so /_next/image had no
   * caller — only the attack surface: three of Next's critical and high
   * advisories in 2026 were in it (SVG RCE, SSRF). With this set the route is
   * not served at all. DECISIONS 282.
   */
  images: { unoptimized: true },
  // Standalone in the production image only, as in apps/webapp (DECISIONS 220).
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
};

export default nextConfig;
