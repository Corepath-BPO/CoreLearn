import { connect } from "node:net";

import { config } from "dotenv";

/**
 * Vitest's global setup: before any test file, is Postgres there?
 *
 * The integration tests fail rather than skip without it, on purpose (see
 * app-fixture.ts). But each one fails with a Prisma connection error, which
 * reads like a bug in the test. Saying what is missing once, at the top,
 * turns forty of those into one instruction. It does not stop the run: the
 * unit tests need no database and still pass (DECISIONS 296).
 */
export default async function checkDatabase(): Promise<void> {
  config({ path: "../../.env", quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) return;

  let host: string;
  let port: number;
  try {
    const parsed = new URL(url);
    host = parsed.hostname;
    port = Number(parsed.port || "5432");
  } catch {
    return;
  }

  if (await reachable(host, port)) return;
  process.stderr.write(
    `\nPostgres is not answering at ${host}:${String(port)}, so the API's integration ` +
      "tests will fail.\nStart it: pnpm db:up && pnpm db:setup\n\n",
  );
}

function reachable(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port, timeout: 1_000 });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}
