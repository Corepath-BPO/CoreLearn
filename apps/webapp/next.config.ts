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
   * Uploaded files, served from the app's own origin.
   *
   * A logo, a cover, a lesson's PDF and its audio are all read by the browser
   * from `/api/v1/files/<id>`, a path on this origin, so they load under the
   * page's own `'self'` policy and with the session cookie first-party. The
   * API's helmet defaults would refuse them cross-origin anyway
   * (Cross-Origin-Resource-Policy: same-origin). Here they are handed on to
   * the API; in production the same path can be routed to the API by
   * whatever sits in front of both. See docs/DECISIONS.md 191.
   *
   * Nothing to forward on the mock, which hands back pictures and bundled
   * samples rather than addresses here.
   */
  rewrites() {
    const api = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
    return Promise.resolve(
      api
        ? [{ source: "/api/v1/files/:fileId", destination: `${api}/files/:fileId` }]
        : [],
    );
  },
};

export default nextConfig;
