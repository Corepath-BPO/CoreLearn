// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { resolveTheme } from "./theme";

/**
 * What "system" means, in the one place it is decided.
 *
 * The live path — somebody turning their laptop dark while the page is open —
 * is a `matchMedia` change listener, and it could not be exercised by hand:
 * the browser pane's colour-scheme emulation flips what the query *returns*
 * without dispatching the event, so no listener fires, including one added
 * from the console to check. What can be pinned down is the function that
 * listener calls, which is this one.
 */

const originalWindow = globalThis.window;

function withMatchMedia(matches: boolean | null) {
  // null stands for an environment with no matchMedia at all: a server
  // render, and every test file in this package that does not ask for one.
  globalThis.window = (matches === null
    ? {}
    : { matchMedia: vi.fn(() => ({ matches })) }) as unknown as Window &
    typeof globalThis;
}

afterEach(() => {
  globalThis.window = originalWindow;
});

describe("resolving a theme preference", () => {
  it.each(["light", "dark"] as const)("takes %s at its word", (chosen) => {
    // Even against the opposite system setting: somebody whose laptop is dark
    // and who wants CoreLearn light has said so, and that is the whole reason
    // this is not a media query.
    withMatchMedia(true);
    expect(resolveTheme(chosen)).toBe(chosen);
    withMatchMedia(false);
    expect(resolveTheme(chosen)).toBe(chosen);
  });

  it("follows the system when asked to", () => {
    withMatchMedia(true);
    expect(resolveTheme("system")).toBe("dark");
    withMatchMedia(false);
    expect(resolveTheme("system")).toBe("light");
  });

  it("falls back to light where there is no system to ask", () => {
    // The server, and the first render before hydration. Light is the palette
    // :root declares, so it is the one already on screen.
    withMatchMedia(null);
    expect(resolveTheme("system")).toBe("light");
  });
});
