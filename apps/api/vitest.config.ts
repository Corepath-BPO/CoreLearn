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
    //
    // Mail, storage and jobs are pinned too, and that is not optional. The
    // tests load the repo's .env, which carries real Microsoft and R2
    // credentials; a developer who sets MAIL_TRANSPORT=graph or
    // STORAGE_DRIVER=s3 there to try them would otherwise have the suite
    // emailing fixture addresses and writing fixtures into the real bucket.
    // Values set here win over .env, which never overrides what is set.
    //
    // So is the default organisation. Tests that send no Host header land on
    // it, and they are written against the seed's — a developer pointing
    // their own .env at another organisation should not turn every one of
    // them into a 404. Likewise the base domain: the fixtures live at
    // `*.corelearn.app`, whatever domain .env is set up to serve.
    env: {
      NODE_ENV: "test",
      MAIL_TRANSPORT: "memory",
      STORAGE_DRIVER: "memory",
      JOBS_ENABLED: "false",
      DEFAULT_TENANT_SLUG: "northwind",
      APP_BASE_DOMAIN: "corelearn.app",
    },
    include: ["src/**/*.test.ts"],
    // Reading a Word document starts a thread (DECISIONS 307), which inherits
    // this and so can load the source rather than a build of it.
    execArgv: ["--import", "./src/test/typescript-threads.ts"],
    // Says "start Postgres" once when it is not running, instead of leaving
    // every integration file to fail with a connection error.
    globalSetup: ["./src/test/database-check.ts"],
    // The integration tests talk to a real Postgres and share one seeded
    // dataset, so they cannot run against each other in parallel.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
