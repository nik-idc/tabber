import { expect, test, type Page } from "@playwright/test";
import { createAccount, logIn } from "./account-helpers";
import { createTab } from "./tab-helpers";

const prompt = (page: Page) => page.getByText(/tabs? on this device\./);

/** The titles of the cards on screen, in order. */
function cardTitles(page: Page) {
  return page
    .getByRole("article")
    .getByLabel("Title", { exact: true })
    .evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    );
}

test("moves every tab on this device into the account, once", async ({
  page,
  browser,
}) => {
  // Made while logged out, so they're in this browser. Newest first.
  await page.goto("/me");
  for (const title of ["One", "Two", "Three"]) await createTab(page, title);

  const user = await createAccount(page);
  await page.goto("/me");
  await expect(prompt(page)).toHaveText(/You have 3 tabs on this device\./);
  await page.getByRole("button", { name: "Move all" }).click();

  // No tabs on this device anymore, so no account/device tabs either.
  await expect(prompt(page)).toBeHidden();
  await expect(page.getByRole("tablist")).toBeHidden();
  await expect.poll(() => cardTitles(page)).toEqual(["Three", "Two", "One"]);
  await page.reload();
  await expect.poll(() => cardTitles(page)).toHaveLength(3);
  await expect(prompt(page)).toBeHidden();

  // They're in the account, so another device has them too.
  const other = await (await browser.newContext()).newPage();
  await logIn(other, user.username, user.password);
  await expect.poll(() => cardTitles(other)).toEqual(["Three", "Two", "One"]);
});

test("moves one tab at a time, keeping its link, after Not now", async ({
  page,
}) => {
  await page.goto("/me");
  await createTab(page, "Solo");
  await createTab(page, "Other");
  const soloUrl = await page
    .getByRole("link", { name: "Open Solo" })
    .getAttribute("href");

  await createAccount(page);
  await page.goto("/me");
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(prompt(page)).toBeHidden();
  await page.reload();
  await expect(page.getByRole("tab", { name: /On this device/ })).toBeVisible();
  await expect(prompt(page)).toBeHidden();

  // From the card. It asks first.
  await page.getByRole("tab", { name: /On this device/ }).click();
  const solo = page
    .getByRole("article")
    .filter({ has: page.getByRole("link", { name: "Open Solo" }) });
  await solo.getByRole("button", { name: "Move to account" }).click();
  await expect(
    solo.getByText("It will be saved there instead of in this browser."),
  ).toBeVisible();
  await solo.getByRole("button", { name: "No" }).click();
  await solo.getByRole("button", { name: "Move to account" }).click();
  await solo.getByRole("button", { name: "Yes" }).click();
  await expect(
    page.getByRole("tab", { name: /On this device \(1\)/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: /In your account \(1\)/ }),
  ).toBeVisible();

  // Its old link opens it from the account now.
  await page.goto(soloUrl ?? "");
  await expect(page.getByLabel("Who can open this tab")).toBeVisible();

  // From the tab page.
  await page.goto("/me?list=device");
  await page.getByRole("link", { name: "Open Other" }).click();
  await expect(page).toHaveURL(/\/tab\//);
  const otherUrl = page.url();
  await expect(page.getByLabel("Who can open this tab")).toBeHidden();
  await page.getByRole("button", { name: "Move to account" }).click();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(page.getByLabel("Who can open this tab")).toBeVisible();
  expect(page.url()).toBe(otherUrl);
  await expect(page.getByText("Saved")).toBeVisible();

  await page.goto("/me");
  await expect(page.getByRole("tablist")).toBeHidden();
  await expect.poll(() => cardTitles(page)).toEqual(["Other", "Solo"]);
});
