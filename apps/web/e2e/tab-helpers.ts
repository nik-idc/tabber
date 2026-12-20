import { expect, type Page } from "@playwright/test";

/** Creates a tab from My tabs, in the first list, and names it. */
export async function createTab(page: Page, title: string) {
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

/**
 * Picks who can open the open tab, and waits until the server has it. The
 * page changes right away, before the save is done, so leaving or reloading
 * the page any sooner could cancel the save.
 */
export async function setVisibility(page: Page, visibility: string) {
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().includes("/api/tabs/"),
  );
  await page.getByLabel("Who can open this tab").selectOption(visibility);
  expect((await saved).ok()).toBe(true);
}
