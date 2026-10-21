import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

import { reseed, signInThroughApi, target, type Persona } from "./backend";

/**
 * Signing in, for a mock that has no sign-in.
 *
 * Phase 1 picks who you are from the dev toolbar, which writes to
 * sessionStorage. Setting the same key before the first script runs puts the
 * app in that state on the very first render, so a test never has to drive the
 * toolbar or wait out a persona switch. When the API lands this is the one
 * function that changes.
 *
 * Latency is pinned to `fast` because the mock's normal band is 150–600ms per
 * request and a screen that fires four of them would spend most of the test
 * waiting for a delay that exists to make skeletons reviewable by eye.
 */
export type { Persona };

export async function signInAs(page: Page, persona: Persona): Promise<void> {
  /*
   * Against the real API this is an actual sign-in — there is no persona to
   * pick, only an account to be. Against the mock it stays what it was.
   *
   * The specs call the same function either way, which is the point: a test
   * that had to know which backend it was running against would be testing
   * the backend rather than the product.
   */
  if (target === "api") {
    await signInThroughApi(page, persona);
    return;
  }

  await page.addInitScript((who: string) => {
    window.sessionStorage.setItem(
      "corelearn.mock.config.v1",
      JSON.stringify({ persona: who, latency: "fast", emptyMode: false }),
    );
  }, persona);
}

/**
 * Puts the browser on a chosen palette, through the control that sets it.
 *
 * Writing the localStorage cache instead does not work, and the reason is the
 * design working: the cache exists only so the first frame is not the wrong
 * colour, and the person's saved preference overwrites it the moment the
 * session arrives. So this saves the preference, which costs one page load
 * and proves the whole chain on the way past.
 */
export async function chooseTheme(page: Page, theme: "Light" | "Dark"): Promise<void> {
  await page.goto("/settings");

  const option = page.getByRole("radio", { name: theme, exact: true });
  await expect(option).toBeVisible({ timeout: 15_000 });
  await option.click();

  await expect(page.locator("html")).toHaveAttribute("data-theme", theme.toLowerCase());
}

/**
 * Takes the dev toolbar out of the way.
 *
 * It is pinned bottom-left at z-50 and sits squarely on top of the admin
 * sidebar's collapse button, so a test that clicks that control is told the
 * toolbar intercepted the click — which is true, and is about a dev-only
 * overlay rather than about the product. Hidden with CSS rather than a flag,
 * because the alternative is an app-level switch that exists only for tests.
 *
 * It is hidden, not removed: a test that genuinely needs the toolbar can
 * still find it in the DOM.
 */
export async function hideDevToolbar(page: Page): Promise<void> {
  await page.addStyleTag({
    content: '[data-slot="dev-toolbar"] { display: none !important; }',
  });
}

/** Starts every test from the seed, so one test cannot set up the next. */
export async function freshData(page: Page): Promise<void> {
  /*
   * Against the real API that means putting the database back, because the
   * branding specs change the organisation colour and it stays changed. Three
   * seconds a test, which is why that run is serial.
   */
  if (target === "api") {
    await reseed();
    return;
  }

  await page.addInitScript(() => {
    // Once per test, not once per navigation. An init script runs on every
    // load, so clearing the store unconditionally would undo anything the
    // test had saved the moment it opened a second page — which is exactly
    // the kind of state a test about saving needs to carry with it.
    const ONCE = "corelearn.e2e.seeded";
    if (window.sessionStorage.getItem(ONCE)) return;
    window.sessionStorage.removeItem("corelearn.mock.store.v1");
    window.sessionStorage.setItem(ONCE, "1");
  });
}

/**
 * An axe scan of whatever is on screen, failing on anything it finds.
 *
 * Limited to the WCAG 2.2 AA rule tags the brief asks for. Axe catches perhaps
 * a third of what an audit would, so a green run is a floor rather than a
 * finish line — the contrast and keyboard work is still checked by hand.
 */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  const found = results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact ?? "unknown"}) on ${String(
        violation.nodes.length,
      )}: ${violation.nodes
        .map((node) => node.target.join(" "))
        .slice(0, 4)
        .join(", ")}`,
  );

  expect(found, found.join("\n")).toEqual([]);
}
