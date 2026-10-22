import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript source, not build output.
  transpilePackages: ["@corelearn/ui", "@corelearn/contracts", "@corelearn/api-client"],
  typedRoutes: true,
  // Next's dev indicator defaults to bottom-left, which is where DevToolbar
  // lives — it sat on top of the persona switcher and swallowed the clicks.
  devIndicators: { position: "bottom-right" },
  // Required for `output: "standalone"` in a monorepo (phase 3 Docker images).
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),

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
    const api = process.env.NEXT_PUBLIC_API_URL;
    const target = api && !api.startsWith("/") ? api.replace(/\/+$/, "") : null;
    return Promise.resolve(
      target ? [{ source: "/api/v1/:path*", destination: `${target}/:path*` }] : [],
    );
  },
};

export default nextConfig;
