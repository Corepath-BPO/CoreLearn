import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript source, not build output.
  transpilePackages: ["@corelearn/ui", "@corelearn/contracts", "@corelearn/api-client"],
  typedRoutes: true,
  // Required for `output: "standalone"` in a monorepo (phase 3 Docker images).
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
};

export default nextConfig;
