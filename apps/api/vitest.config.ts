import { defineConfig } from "vitest/config";
import swc from "unplugin-swc";

/**
 * SWC rather than vitest's default esbuild transform.
 *
 * esbuild implements `experimentalDecorators` but not `emitDecoratorMetadata`,
 * and NestJS resolves constructor injection from exactly that metadata. Under
 * esbuild a testing module fails to build with "Nest can't resolve
 * dependencies", naming an argument index — which reads like a wiring mistake
 * and is actually a missing compiler feature.
 *
 * The parser options mirror tsconfig: legacy decorators, with metadata.
 */
export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: "es6" },
      jsc: {
        target: "es2023",
        parser: { syntax: "typescript", decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
  test: {
    environment: "node",
    // Silences the pino request logger and tells the seeder guard this is a
    // test database. Set here rather than in .env so a developer running the
    // API by hand still gets readable logs.
    env: { NODE_ENV: "test" },
    include: ["src/**/*.test.ts"],
    // The integration tests talk to a real Postgres and share one seeded
    // dataset, so they cannot run against each other in parallel.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
