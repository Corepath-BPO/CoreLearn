// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * No page tells a tenant's people about us.
 *
 * Every other mention of the product in this app goes through
 * `useProductName`, which means somebody would have to actively write
 * "CoreLearn" into a string to undo the white-labelling. Page metadata is
 * where that is easiest to do without noticing, because it is a static export
 * the server renders and no screen displays — the kind of thing that is only
 * ever seen in a link preview, by which time it is somebody else's screenshot.
 *
 * So this walks the app directory rather than listing the files: a page added
 * next year is covered without anybody remembering this exists.
 */

const APP = fileURLToPath(new URL(".", import.meta.url));
const VENDOR = "CoreLearn";

/**
 * The exceptions, each of which is a decision rather than an oversight.
 *
 * The certificate check is the platform vouching for a claim an organisation
 * made, and a page wearing their name would be them vouching for themselves
 * (DECISIONS 093, 099). The dev pages are ours and are not shipped to anyone.
 */
const OURS = ["verify", "dev"];

function pagesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pagesUnder(path);
    return entry.name === "page.tsx" ? [path] : [];
  });
}

/** The route a page file belongs to, as segments, ignoring (groups). */
function segmentsOf(file: string): string[] {
  return file
    .slice(APP.length)
    .replace(/\\/g, "/")
    .split("/")
    .slice(0, -1)
    .filter((segment) => segment.length > 0 && !segment.startsWith("("));
}

const pages = pagesUnder(APP).filter(
  (file) => !segmentsOf(file).some((segment) => OURS.includes(segment)),
);

describe("page metadata", () => {
  it("finds the pages to check", () => {
    // A refactor that moves the app directory should fail loudly here rather
    // than silently checking nothing.
    expect(pages.length).toBeGreaterThan(20);
  });

  it.each(pages.map((file) => [segmentsOf(file).join("/") || "/", file]))(
    "%s does not name the vendor",
    (_route, file) => {
      const source = readFileSync(file, "utf8");
      const description = /description:\s*"([^"]*)"/.exec(source)?.[1] ?? "";
      const title = /title:\s*"([^"]*)"/.exec(source)?.[1] ?? "";

      expect(
        `${title} ${description}`,
        `${file} names the product in its metadata; use the organisation's own name, or no name at all`,
      ).not.toContain(VENDOR);
    },
  );
});
