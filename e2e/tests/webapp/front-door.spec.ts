import {
  approveSignup,
  createStaff,
  DEMO_PASSWORD,
  deleteOrganisation,
  deleteStaff,
  personaEmail,
  target,
} from "../backend";
import { expect, freshData, test } from "../fixtures";
import { emailTo, linkIn } from "../mailpit";

/**
 * The bare domain — plain localhost here — and how somebody gets from it to
 * their own organisation's address.
 *
 * Against the API: signing in there hands off to the organisation's own
 * subdomain and carries on to where the person was going; somebody at two
 * organisations chooses; a forgotten password is reset from the organisation
 * the address is at. The mock is one organisation and has no bare domain, so
 * it runs only the last test, the continue page's own refusal. See
 * docs/DECISIONS.md 212.
 */

/** The same page on the bare domain: the webapp's port, on plain localhost. */
function bare(path: string): string {
  const url = new URL(path, test.info().project.use.baseURL);
  url.hostname = "localhost";
  return url.toString();
}

test.beforeEach(async ({ page }) => {
  await freshData(page);
});

test("signing in on the bare domain lands you at your organisation, where you were going", async ({
  page,
}) => {
  test.skip(target !== "api", "The mock is one organisation, with no bare domain.");

  await page.goto(bare("/admin/users"));
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/login\?next=%2Fadmin%2Fusers$/);
  // CoreLearn's own name: this address is no organisation's.
  await expect(page.getByRole("heading", { level: 1, name: "CoreLearn" })).toBeVisible();

  await page.getByLabel("Email").fill(personaEmail("ADMIN"));
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  // At Northwind's own address, signed in, on the page asked for — and with
  // nothing left in the address bar of the handoff that got them there.
  await expect(page).toHaveURL(/^http:\/\/northwind\.localhost:\d+\/admin\/users$/);
  await expect(page).toHaveTitle(/Northwind Academy/);
});

test("somebody at two organisations chooses which to go to", async ({ page }) => {
  test.skip(target !== "api", "The mock is one organisation, with no bare domain.");

  // A second organisation, made by the seed's learner with the same password,
  // the way anybody makes one: through sign-up, approved in the console.
  const slug = `e2e-front-door-${String(Date.now())}`;
  const email = personaEmail("LEARNER");

  try {
    await createStaff();
    await page.goto(bare("/signup"));
    await page.getByLabel("Organisation name").fill("E2E Front Door Ltd");
    await page.getByLabel("Address").fill(slug);
    await expect(page.getByText("That address is free.")).toBeVisible();
    await page.getByLabel("Your first name").fill("Gust");
    await page.getByLabel("Last name").fill("Waters-Hickle");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
    await page.getByLabel("Confirm password").fill(DEMO_PASSWORD);
    const asked = new Date();
    await page.getByRole("button", { name: "Create organisation" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

    const message = await emailTo(email, { since: asked });
    await page.goto(linkIn(message, "/signup/confirm/"));
    // Confirming creates nothing: the request waits for CoreLearn's staff.
    await expect(
      page.getByRole("heading", { name: /We.re reviewing your request/ }),
    ).toBeVisible();
    await approveSignup(
      page,
      test.info().project.use.baseURL ?? "",
      "E2E Front Door Ltd",
    );

    // Now the bare domain has two to offer.
    await page.goto(bare("/login"));
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(
      page.getByRole("heading", { name: "Choose an organisation" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /E2E Front Door Ltd/ })).toBeVisible();
    await page.getByRole("button", { name: /Northwind Group/ }).click();

    await expect(page).toHaveURL(/^http:\/\/northwind\.localhost:\d+\/$/);
    await expect(page).toHaveTitle(/Northwind Academy/);
  } finally {
    await deleteOrganisation(slug);
    await deleteStaff();
  }
});

test("a forgotten password is reset from the organisation the address is at", async ({
  page,
}) => {
  test.skip(target !== "api", "The mock sends no email.");

  const email = personaEmail("INSTRUCTOR");
  await page.goto(bare("/forgot-password"));
  await page.getByLabel("Email").fill(email);
  const asked = new Date();
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // Northwind's own email, linking to Northwind's own address.
  const message = await emailTo(email, { since: asked });
  expect(message.subject).toBe("Reset your Northwind Academy password");
  expect(new URL(linkIn(message, "/reset-password")).hostname).toBe(
    "northwind.localhost",
  );
});

test("a handoff nobody issued signs nobody in, and leaves the address bar", async ({
  page,
}) => {
  await page.goto("/login/continue#token=made-up&next=%2Fadmin");

  await expect(
    page.getByRole("heading", { name: "That did not sign you in" }),
  ).toBeVisible();
  await expect(
    page.getByText("That sign-in link has expired. Sign in again."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login\/continue$/);
});
