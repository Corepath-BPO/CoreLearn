import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

// One .env, at the repo root, next to the docker-compose file that defines the
// database it describes. Per-package .env files would mean the same connection
// string written down in two places, which is one place too many for a value
// that has to match a container's configuration exactly.
//
// Relative to the working directory rather than to this file, because every
// Prisma command is run from this package — that is where the config lives, so
// it is where the CLI is invoked.
config({ path: "../../.env" });

/**
 * Prisma CLI configuration.
 *
 * This file exists because Prisma 7 moved the connection string out of
 * schema.prisma. The schema now describes only shape; where to reach the
 * database is a deployment concern and belongs with the other deployment
 * concerns. The running application never reads this file — it passes a
 * driver adapter to PrismaClient instead (see src/client.ts). Only the CLI
 * does: migrate, db push, studio, seed.
 *
 * `dotenv/config` is imported for its side effect. Node does not read .env on
 * its own, and the CLI is invoked directly rather than through a runner that
 * would load one.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",

    /*
     * Run through tsx, because the seeder is TypeScript that imports the
     * mock's own buildSeed() from @corelearn/api-client — workspace source,
     * not built output. The whole point is that the database comes up holding
     * exactly the data phase 1 was designed against, so the seed data and the
     * fixtures cannot drift apart.
     */
    seed: "tsx prisma/seed.ts",
  },

  datasource: {
    url: env("DATABASE_URL"),
  },
});
