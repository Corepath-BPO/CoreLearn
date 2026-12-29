import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PermissionSchema } from "@corelearn/contracts";

/**
 * Every permission in the contract is checked by the API somewhere.
 *
 * A permission nothing checks only hides a button in the interface, and a
 * hidden button is not a rule. That is how `report:export` existed for months
 * while anybody with `report:view` could take the rows (COR-6, DECISIONS
 * 316). This reads the API's own source, outside the file that grants the
 * permissions and outside the tests, for each one in quotes.
 */

const SRC = fileURLToPath(new URL("..", import.meta.url));
const GRANTS = join(SRC, "auth", "permissions.ts");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "test" ? [] : sources(path);
    return entry.name.endsWith(".ts") &&
      !entry.name.endsWith(".test.ts") &&
      path !== GRANTS
      ? [path]
      : [];
  });
}

describe("the permissions the contract defines", () => {
  const text = sources(SRC)
    .map((path) => readFileSync(path, "utf8"))
    .join("\n");

  it.each(PermissionSchema.options)("checks %s somewhere in the API", (permission) => {
    expect(text).toContain(`"${permission}"`);
  });
});
