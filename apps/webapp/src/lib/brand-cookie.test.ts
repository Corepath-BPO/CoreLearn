// @vitest-environment node
import { describe, expect, it } from "vitest";

import { brandCookieValue, readBrandCookie, VENDOR_MANIFEST } from "./brand-cookie";

/**
 * The cookie is the one thing the server takes on the browser's word.
 *
 * Everywhere else in phase 1 the client keeps its state to itself; this
 * crosses over, because a manifest is fetched outside the page and the server
 * has no other way to know whose product it is naming. So what comes back is
 * treated as what it is — a string somebody could have typed into a console —
 * and the failure mode to avoid is an installed app called anything at all.
 */

const round = (value: Record<string, unknown>) =>
  readBrandCookie(encodeURIComponent(JSON.stringify(value)));

describe("reading the brand cookie", () => {
  it("takes a name and a colour", () => {
    expect(round({ name: "Northwind Academy", themeColor: "#2f4fb8" })).toEqual({
      name: "Northwind Academy",
      shortName: "Northwind",
      themeColor: "#2f4fb8",
    });
  });

  it("round-trips what the client writes", () => {
    const written = brandCookieValue({ name: "Acme Learning", themeColor: "#123456" });
    expect(readBrandCookie(written)?.name).toBe("Acme Learning");
  });

  it("shortens a long name to its first word", () => {
    // A home screen shows about a dozen characters under an icon.
    expect(
      round({ name: "Northwind Group Learning Hub", themeColor: "#2f4fb8" }),
    ).toMatchObject({ shortName: "Northwind" });
  });

  it.each([
    ["nothing at all", undefined],
    ["an empty string", ""],
    ["something that is not JSON", "not-json"],
    ["JSON that is not an object", encodeURIComponent('"just a string"')],
    ["an object with no name", encodeURIComponent('{"themeColor":"#2f4fb8"}')],
    ["a name that is only spaces", encodeURIComponent('{"name":"   "}')],
    ["a name that is not a string", encodeURIComponent('{"name":42}')],
  ])("falls back to ours given %s", (_case, raw) => {
    expect(readBrandCookie(raw)).toBeNull();
  });

  it("keeps a name to a length somebody could read", () => {
    const shouted = "N".repeat(500);
    const brand = round({ name: shouted, themeColor: "#2f4fb8" });
    expect(brand?.name.length).toBeLessThanOrEqual(60);
  });

  it("strips control characters rather than rendering them", () => {
    // Built from character codes rather than written in: a literal NUL in a
    // source file is invisible in review and does not survive a formatter.
    const nul = String.fromCharCode(0);
    const escape = String.fromCharCode(27);
    const sneaky = `North${nul}wind${escape}Academy`;

    expect(round({ name: sneaky, themeColor: "#2f4fb8" })?.name).toBe("NorthwindAcademy");
  });

  it.each([
    ["not a colour", "rebeccapurple"],
    ["a short hex", "#fff"],
    ["a hex with no hash", "2f4fb8"],
    ["something with a semicolon in it", "#2f4fb8; background: red"],
    ["a number", 16],
  ])("refuses a theme colour that is %s", (_case, themeColor) => {
    expect(round({ name: "Northwind Academy", themeColor })?.themeColor).toBe(
      VENDOR_MANIFEST.themeColor,
    );
  });

  it("ignores a short name that is longer than the name it shortens", () => {
    const brand = round({
      name: "Acme",
      shortName: "A".repeat(100),
      themeColor: "#2f4fb8",
    });
    expect(brand?.shortName.length).toBeLessThanOrEqual(24);
  });
});
