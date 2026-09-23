import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Unit tests for the app's own logic.
 *
 * Almost everything here is a screen, and screens are covered end to end
 * rather than in jsdom — mounting one means mounting the data layer, the
 * shell and the router to assert something a Playwright test asserts against
 * the real thing. What is left is the handful of pure modules that sit under
 * them, which is what this runs: node environment, no React, no setup file.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
