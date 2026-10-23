import { target } from "../backend";
import { expect, freshData, signInAs, test } from "../fixtures";
import { emailTo, linkIn } from "../mailpit";

/**
 * M18: email, the way the person receiving it meets it.
 *
 * Only against the real API, which sends to Mailpit. The unit and integration
 * tests check what each email says; this checks the one journey that cannot
 * be faked — an administrator invites somebody, the email arrives, and its
 * link is how that person gets in. If any piece of the chain is wrong, the
 * address in the link, the token, the queue, the transport, this is where it
 * shows.
 */

test.describe("email", () => {
  test.skip(target !== "api", "Only the real API sends email.");

  test.beforeEach(async ({ page }) => {
    await freshData(page);
  });

  test("an invitation arrives, and its link signs the new person up", async ({
    page,
    context,
  }) => {
    await signInAs(page, "ADMIN");
    await page.goto("/admin/users");

    await page.getByRole("button", { name: "Invite people" }).click();
    const dialog = page.getByRole("dialog");
    const address = `invitee-${String(Date.now())}@northwind.example`;
    await dialog.getByLabel("Email addresses").fill(address);
    await dialog.getByRole("button", { name: "Send the invite" }).click();
    await expect(dialog).toBeHidden();

    const email = await emailTo(address);
    expect(email.subject).toBe("You're invited to Northwind Academy");

    // Somebody else, now: the administrator's session goes, and the link is
    // all the invitee has.
    await context.clearCookies();
    await page.goto(linkIn(email, "/invite/"));

    await page.getByLabel("First name").fill("Ines");
    await page.getByLabel("Last name").fill("Moreau");
    await page.getByLabel("Password", { exact: true }).fill("a-perfectly-long-password");
    await page.getByLabel("Confirm password").fill("a-perfectly-long-password");
    await page.getByRole("button", { name: "Join and start learning" }).click();

    // Home, signed in as the person who was invited.
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: /^IM$|Ines/ }).first()).toBeVisible();
  });
});
