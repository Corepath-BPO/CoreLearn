import path from "node:path";
import type { NextConfig } from "next";

import { apiTarget } from "./src/lib/api-target";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript source, not build output.
  transpilePackages: ["@corelearn/ui", "@corelearn/contracts", "@corelearn/api-client"],
  typedRoutes: true,
  /*
   * No image optimiser. Nothing here uses next/image, so /_next/image had no
   * caller — only the attack surface: three of Next's critical and high
   * advisories in 2026 were in it (SVG RCE, SSRF). With this set the route is
   * not served at all. DECISIONS 282.
   */
  images: { unoptimized: true },
  // Next's dev indicator defaults to bottom-left, which is where DevToolbar
  // lives — it sat on top of the persona switcher and swallowed the clicks.
  devIndicators: { position: "bottom-right" },
  /*
   * The production image runs Next's standalone server: a server.js with only
   * the files it traced, and no node_modules to install. deploy/Dockerfile
   * sets NEXT_OUTPUT; everywhere else the build stays what `next start` and
   * the e2e suite expect. Tracing starts at the monorepo root, so the
   * workspace packages are found. See docs/DECISIONS.md 220.
   */
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  /*
   * `next dev` locks its build directory, so a second server from this folder
   * — the mock beside the one on the real API — needs a directory of its own.
   * Only the `webapp-mock` launch configuration sets this; everything else,
   * builds included, uses `.next`.
   */
  distDir: process.env.NEXT_DIST_DIR ?? ".next",

  /*
   * The API, through the app's own origin.
   *
   * Every request the browser makes — data, uploads, the files it reads back
   * — goes to `/api/v1` on whichever organisation's subdomain the page is on,
   * and is handed on here to the API. Next forwards the original host as
   * X-Forwarded-Host, which is how the API knows the organisation; the
   * session cookie is set on that subdomain and nowhere else; and every file
   * loads under the page's own `'self'` policy. See docs/DECISIONS.md 191 and
   * 193.
   *
   * In production the same path can be routed to the API by whatever sits in
   * front of both. Either way the API's rate limits read the client's address
   * from X-Forwarded-For, which Next passes on as it arrived: what makes that
   * address true is the load balancer in front appending it, as before.
   *
   * Nothing to forward on the mock.
   */
  rewrites() {
    // Uploads skip this, through src/app/api/v1/files/route.ts: a rewrite
    // forwards at most 10MB of a request body. DECISIONS 201.
    const target = apiTarget();
    return Promise.resolve(
      target ? [{ source: "/api/v1/:path*", destination: `${target}/:path*` }] : [],
    );
  },
};

export default nextConfig;
