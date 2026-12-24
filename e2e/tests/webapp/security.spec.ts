import { DEMO_PASSWORD, personaEmail, target } from "../backend";
import { expect, freshData, signInAs, test } from "../fixtures";

/**
 * M17: what a browser is told to refuse, and who is sent to sign in.
 *
 * Every other spec already fails on a CSP violation (see fixtures.ts), which
 * proves the policy does not break the app. These prove the other half: that
 * it actually refuses the thing it exists to refuse.
 */

test.describe("the content security policy", () => {
  test.beforeEach(async ({ page }) => {
    await freshData(page);
    await signInAs(page, "LEARNER");
  });

  test("comes with every page, nonce and all", async ({ page }) => {
    const response = await page.goto("/learning");
    const policy = response?.headers()["content-security-policy"] ?? "";

    expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(policy).toContain("frame-ancestors 'none'");
  });

  test.describe("against injected markup", () => {
    // This test sets out to cause a violation; the guard would otherwise fail
    // it for succeeding.
    test.use({ failOnCspViolation: false });

    test("refuses an inline event handler, which is the attack", async ({
      page,
      cspViolations,
    }) => {
      await page.goto("/learning");
      await expect(page.getByRole("heading", { name: "My learning" })).toBeVisible();

      /*
       * The shape stored XSS takes in a lesson: an image that fails to load,
       * and a handler that runs when it does. Inserted the way
       * `dangerouslySetInnerHTML` would insert it. The address has a file
       * extension so the proxy leaves it alone and it simply 404s.
       */
      await page.evaluate(() => {
        document.body.insertAdjacentHTML(
          "beforeend",
          '<img src="/no-such-image.png" onerror="window.__e2eInjectedRan = true">',
        );
      });

      await expect.poll(() => cspViolations.length).toBeGreaterThan(0);
      expect(cspViolations.join("\n")).toMatch(/^script-src/m);
      expect(
        await page.evaluate(
          () => (window as { __e2eInjectedRan?: boolean }).__e2eInjectedRan,
        ),
      ).toBeUndefined();
    });
  });
});

test.describe("signing in", () => {
  // The mock has no session cookie to look for — its session is the dev
  // toolbar's persona — so there is nothing for the proxy to redirect on.
  test.skip(target !== "api", "Only the real API issues a session cookie.");

  test.beforeEach(async ({ page }) => {
    await freshData(page);
  });

  test("sends somebody with no session to sign in, and back where they were going", async ({
    page,
  }) => {
    await page.goto("/admin/users");

    // Before the page rendered, not after a shell failed to load.
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fusers$/);

    await page.getByLabel("Email").fill(personaEmail("ADMIN"));
    await page.getByLabel("Password").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/admin\/users$/);
  });

  test("does not follow a return address to another site", async ({ page }) => {
    await page.goto("/login?next=%2F%2Fevil.example%2Fphish");

    await page.getByLabel("Email").fill(personaEmail("LEARNER"));
    await page.getByLabel("Password").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/^http:\/\/northwind\.localhost:\d+\/$/);
  });
});

/*
 * Next's image optimiser is switched off (DECISIONS 282). Uploaded images are
 * served by the API, never through next/image, so the route had no caller and
 * three of Next's 2026 advisories (RCE through an SVG, SSRF) were in it. With
 * it on, this request for an image that exists would be resized and answer 200.
 */
test("Next's image optimiser is not served", async ({ request }) => {
  const response = await request.get("/_next/image?url=%2Ficon-192.png&w=64&q=75");
  expect(response.status()).toBe(404);
});
