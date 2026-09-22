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
};

export default nextConfig;
