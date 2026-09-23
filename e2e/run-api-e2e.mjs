import { spawn } from "node:child_process";

/**
 * Runs the same specs against the real API.
 *
 * A five-line script rather than a dependency: setting an environment
 * variable inline in an npm script is bash syntax, which Windows `cmd` does
 * not understand, and `cross-env` exists to paper over exactly that. Node
 * spawns processes with an environment on every platform.
 *
 * Needs `docker compose up -d`, `pnpm db:setup`, and the API running.
 */
// One string rather than a command plus an args array: with `shell: true`
// Node concatenates them unescaped and warns about it (DEP0190), and there is
// nothing here to escape.
const child = spawn("pnpm exec playwright test --project=webapp", {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, E2E_TARGET: "api" },
});

child.on("exit", (code) => process.exit(code ?? 1));
