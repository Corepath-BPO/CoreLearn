// @vitest-environment node
import { describe, expect, it } from "vitest";
import { LogoSourceSchema } from "@corelearn/contracts";

import { checkLogoFile, LOGO_ACCEPT, MAX_LOGO_BYTES } from "./read-logo-file";

/**
 * The gate in front of a file somebody chose off their own machine.
 *
 * The reading itself needs a FileReader and is covered end to end, where a
 * real browser does it. What is worth pinning down here is what gets through
 * — because everything that does ends up in the tenant record, rendered on
 * every screen, and in phase 1 stored in sessionStorage where there is not
 * much room to be wrong.
 */

const file = (type: string, size: number) => ({ type, size });

describe("what counts as a logo", () => {
  it.each(["image/png", "image/jpeg", "image/svg+xml", "image/webp"])(
    "accepts %s",
    (type) => {
      expect(checkLogoFile(file(type, 10_000))).toBeNull();
    },
  );

  it.each([
    ["a PDF", "application/pdf"],
    ["a video", "video/mp4"],
    ["an HTML page", "text/html"],
    ["nothing at all", ""],
    ["something invented", "image/vnd.adobe.photoshop"],
    ["a near miss", "image/svg"],
  ])("refuses %s", (_case, type) => {
    expect(checkLogoFile(file(type, 10_000))?.ok).toBe(false);
  });

  it("offers the browser the same list it enforces", () => {
    // The picker filters and the check rejects; a disagreement between them
    // is a dialog that lets you choose a file it then refuses.
    for (const type of LOGO_ACCEPT.split(",")) {
      expect(checkLogoFile(file(type, 1_000))).toBeNull();
    }
  });
});

describe("how big a logo may be", () => {
  it("takes one right on the limit", () => {
    expect(checkLogoFile(file("image/png", MAX_LOGO_BYTES))).toBeNull();
  });

  it("refuses one a byte over, and says how big it was", () => {
    const result = checkLogoFile(file("image/png", MAX_LOGO_BYTES + 1));
    expect(result?.ok).toBe(false);
    // The number matters: "too big" without a size is a message that leaves
    // somebody guessing how much to shrink it by.
    expect(result?.ok === false && result.reason).toMatch(/256KB/);
  });

  it("refuses an empty one", () => {
    expect(checkLogoFile(file("image/png", 0))?.ok).toBe(false);
  });
});

describe("the contract agrees", () => {
  it.each([
    ["an uploaded PNG", "data:image/png;base64,iVBORw0KGgo="],
    ["an uploaded SVG", "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="],
    ["a hosted logo", "https://northwind.example.com/logo.svg"],
    ["a bundled one", "/media/northwind-logo.svg"],
  ])("takes %s", (_case, value) => {
    expect(LogoSourceSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    ["a script pretending to be a picture", "data:text/html;base64,PHNjcmlwdD4="],
    ["a data URL with no media type", "data:base64,AAAA"],
    ["a javascript URL", "javascript:alert(1)"],
    ["an empty string", ""],
    ["a bare word", "logo.png"],
  ])("refuses %s", (_case, value) => {
    expect(LogoSourceSchema.safeParse(value).success).toBe(false);
  });
});
