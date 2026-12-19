import { expect, test, type Browser, type Page } from "@playwright/test";
import { createAccount, logIn, type User } from "./account-helpers";

/** Creates a tab from My tabs, in the first list, and names it. */
async function createTab(page: Page, title: string) {
  await page.getByRole("button", { name: "New tab" }).click();
  const titleInput = page
    .getByRole("article")
    .first()
    .getByLabel("Title", { exact: true });
  await expect(titleInput).toHaveValue("Untitled tab");
  await titleInput.fill(title);
  await titleInput.press("Enter");
  await expect(page.getByRole("link", { name: `Open ${title}` })).toBeVisible();
}

/** A second browser with its own cookies and storage: another device. */
async function otherDevice(browser: Browser, user?: User) {
  const page = await (await browser.newContext()).newPage();
  if (user) {
    await logIn(page, user.username, user.password);
    await expect(page).toHaveURL(/\/me$/);
  }
  return page;
}

// TabUI's screen reader announcements also use role="status", so find ours
// by its text.
function saveStatus(page: Page) {
  return page.getByText(/^(Saved|Saving…|Couldn't save.*)$/);
}

function scoreName(page: Page) {
  return page.locator(".tu-editor").getByLabel("Score name");
}

test("tabs made while logged in are in the account, on any device", async ({
  page,
  browser,
}) => {
  const user = await createAccount(page);
  await page.goto("/me");
  await expect(
    page.getByText("No tabs in your account yet. Create one to get started."),
  ).toBeVisible();

  await createTab(page, "Cloud tab");
  // Nothing in this browser, so there are no tabs to switch lists.
  await expect(page.getByRole("tablist")).toBeHidden();
  await page.getByRole("link", { name: "Open Cloud tab" }).click();
  await scoreName(page).fill("Enter Sandman");
  await expect(saveStatus(page)).toHaveText("Saved");

  const laptop = await otherDevice(browser, user);
  await laptop.getByRole("link", { name: "Open Enter Sandman" }).click();
  await expect(scoreName(laptop)).toHaveValue("Enter Sandman");
});

test("tabs in this browser stay listed apart after logging in", async ({
  page,
}) => {
  await page.goto("/me");
  await createTab(page, "Made logged out");

  await createAccount(page);
  await page.goto("/me");
  const account = page.getByRole("tab", { name: "In your account (0)" });
  const device = page.getByRole("tab", { name: "On this device (1)" });
  await expect(account).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByText("No tabs in your account yet. Create one to get started."),
  ).toBeVisible();

  // The arrow keys move between the tabs, like in other tab controls.
  await account.focus();
  await page.keyboard.press("ArrowRight");
  await expect(device).toBeFocused();
  await expect(device).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel");
  await expect(
    panel.getByRole("link", { name: "Open Made logged out" }),
  ).toBeVisible();
  // The open list is in the URL, so it survives a reload.
  await page.reload();
  await expect(device).toHaveAttribute("aria-selected", "true");

  // It still opens and saves as before.
  await panel.getByRole("link", { name: "Open Made logged out" }).click();
  await scoreName(page).fill("Still local");
  await expect(saveStatus(page)).toHaveText("Saved");
  await page.goBack();
  await expect(
    panel.getByRole("link", { name: "Open Still local" }),
  ).toBeVisible();

  // A new tab goes to the account, so that list opens.
  await page.getByRole("button", { name: "New tab" }).click();
  await expect(
    page.getByRole("tab", { name: "In your account (1)" }),
  ).toHaveAttribute("aria-selected", "true");
});

test("shared tabs open read-only for others; private ones don't open", async ({
  page,
  browser,
}) => {
  const user = await createAccount(page);
  await page.goto("/me");
  await createTab(page, "Riff");
  await page.getByRole("link", { name: "Open Riff" }).click();
  await expect(page).toHaveURL(/\/tab\//);
  const tabUrl = page.url();

  const visibility = page.getByLabel("Who can open this tab");
  await expect(visibility).toHaveValue("private");
  await expect(page.getByRole("button", { name: "Copy link" })).toBeHidden();

  // A logged-out visitor can't open a private tab.
  const visitor = await otherDevice(browser);
  await visitor.goto(tabUrl);
  await expect(
    visitor.getByRole("heading", { name: "Tab not found" }),
  ).toBeVisible();

  await visibility.selectOption("unlisted");
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
  // The change is saved right away.
  await page.reload();
  await expect(visibility).toHaveValue("unlisted");

  await visitor.reload();
  await expect(
    visitor.getByText(`View only · Shared by ${user.username}`),
  ).toBeVisible();
  await expect(visitor.locator(".tu-editor")).toHaveCount(1);
  await expect(saveStatus(visitor)).toHaveCount(0);

  await visibility.selectOption("private");
  await expect(page.getByRole("button", { name: "Copy link" })).toBeHidden();
  await visitor.reload();
  await expect(
    visitor.getByRole("heading", { name: "Tab not found" }),
  ).toBeVisible();
});

test("a save from an outdated copy is refused instead of overwriting", async ({
  page,
  browser,
}) => {
  const user = await createAccount(page);
  await page.goto("/me");
  await createTab(page, "Shared draft");
  await page.getByRole("link", { name: "Open Shared draft" }).click();
  await expect(page).toHaveURL(/\/tab\//);

  // The same tab, open on a second device before the first one saves.
  const phone = await otherDevice(browser, user);
  await phone.goto(page.url());
  await expect(scoreName(phone)).toHaveValue("Shared draft");

  await scoreName(page).fill("From the laptop");
  await expect(saveStatus(page)).toHaveText("Saved");

  await scoreName(phone).fill("From the phone");
  await expect(
    phone.getByText(
      "This tab was changed somewhere else. Your changes aren't saved.",
    ),
  ).toBeVisible();

  // Reloading gets the laptop's version; nothing was overwritten.
  await phone.getByRole("button", { name: "Reload" }).click();
  await expect(scoreName(phone)).toHaveValue("From the laptop");
});
