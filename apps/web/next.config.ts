import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@corelearn/ui"],
  typedRoutes: true,
  // Standalone in the production image only, as in apps/webapp (DECISIONS 220).
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
};

export default nextConfig;
