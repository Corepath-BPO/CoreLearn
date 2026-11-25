import { deleteOrganisation, target } from "../backend";
import { expect, freshData, test } from "../fixtures";
import { emailTo, linkIn } from "../mailpit";

/**
 * Creating an organisation, from "Start free" to its own dashboard.
 *
 * Against the mock, the form: the address it suggests, the addresses it
 * refuses, and the email it says it sent. Against the API, the rest — the
 * email arrives, its link opens on the front door (the new subdomain has no
 * certificate until the organisation exists), and that creates it and lands
 * its administrator on its own subdomain, signed in. See docs/DECISIONS.md
 * 194 and 227.
 */

test.beforeEach(async ({ page }) => {
  await freshData(page);
});

test("the address follows the name, and is checked as it is typed", async ({ page }) => {
  await page.goto("/signup");
  await expect(
    page.getByRole("heading", { name: "Create your organisation" }),
  ).toBeVisible();

  await page.getByLabel("Organisation name").fill("Northwind");
  await expect(page.getByLabel("Address")).toHaveValue("northwind");
  await expect(page.getByText("That address is taken. Try another.")).toBeVisible();

  await page.getByLabel("Address").fill("admin");
  await expect(page.getByText("That address is reserved. Try another.")).toBeVisible();

  await page.getByLabel("Address").fill("northwind-learning");
  await expect(page.getByText("That address is free.")).toBeVisible();
});

test("signing up sends a link, and the link creates the organisation", async ({
  page,
}) => {
  const slug = `e2e-signup-${String(Date.now())}`;
  const email = `${slug}@example.test`;

  try {
    await page.goto("/signup");
    await page.getByLabel("Organisation name").fill("E2E Sign-up Ltd");
    await page.getByLabel("Address").fill(slug);
    await expect(page.getByText("That address is free.")).toBeVisible();
    await page.getByLabel("Your first name").fill("Robin");
    await page.getByLabel("Last name").fill("Owner");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("a long enough password");
    await page.getByLabel("Confirm password").fill("a long enough password");
    await page.getByRole("button", { name: "Create organisation" }).click();

    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();

    // The mock has nowhere to make an organisation; the rest is the API's.
    if (target !== "api") return;

    const message = await emailTo(email);
    expect(message.subject).toBe("Confirm your email to create E2E Sign-up Ltd");
    const link = linkIn(message, "/signup/confirm/");
    expect(new URL(link).hostname).toBe("app.localhost");

    // Created on the front door, then on to its own address, signed in there.
    await page.goto(link);
    await expect(page).toHaveURL(new RegExp(`^http://${slug}\\.localhost:\\d+/admin$`));
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByText("Getting set up")).toBeVisible();
    await expect(page).toHaveTitle(/E2E Sign-up Ltd/);
  } finally {
    if (target === "api") await deleteOrganisation(slug);
  }
});
