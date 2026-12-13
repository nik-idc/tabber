import { expect, test, type Page } from "@playwright/test";

/** Creates a tab from My tabs and names it. */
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

test("opens one tab after another", async ({ page }) => {
  await page.goto("/me");
  await createTab(page, "First");
  await createTab(page, "Second");

  // TabUI's root element. Only one may exist at a time.
  const editor = page.locator(".tu-editor");

  await page.getByRole("link", { name: "Open First" }).click();
  await expect(editor).toHaveCount(1);
  await expect(editor.getByLabel("Score name")).toHaveValue("First");

  await page.goBack();
  await page.getByRole("link", { name: "Open Second" }).click();
  await expect(editor).toHaveCount(1);
  await expect(editor.getByLabel("Score name")).toHaveValue("Second");
});

test("shows a message for a tab that doesn't exist", async ({ page }) => {
  await page.goto("/tab/no-such-tab");
  await expect(
    page.getByRole("heading", { name: "Tab not found" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to my tabs" }).click();
  await expect(page.getByRole("heading", { name: "My tabs" })).toBeVisible();
});

test("saves edits, and they survive a reload", async ({ page }) => {
  await page.goto("/me");
  await createTab(page, "Draft");
  await page.getByRole("link", { name: "Open Draft" }).click();

  // TabUI's screen reader announcements also use role="status", so find
  // ours by its text.
  const saveStatus = page.getByText(/^(Saved|Saving…|Couldn't save)$/);
  await expect(saveStatus).toHaveText("Saved");

  const scoreName = page.locator(".tu-editor").getByLabel("Score name");
  await scoreName.fill("Enter Sandman");
  await expect(saveStatus).toHaveText("Saved");

  await page.reload();
  await expect(scoreName).toHaveValue("Enter Sandman");
});

test("asks before reloading with unsaved edits", async ({ page }) => {
  await page.goto("/me");
  await createTab(page, "Draft");
  await page.getByRole("link", { name: "Open Draft" }).click();

  const saveStatus = page.getByText(/^(Saved|Saving…|Couldn't save)$/);
  const scoreName = page.locator(".tu-editor").getByLabel("Score name");
  await scoreName.fill("Enter Sandman");

  // Reload before the save is done. The browser asks first; choose to stay.
  const dialogType = new Promise<string>((resolve) => {
    page.once("dialog", (dialog) => {
      resolve(dialog.type());
      void dialog.dismiss();
    });
  });
  await page.evaluate(() => location.reload());
  expect(await dialogType).toBe("beforeunload");

  // The save finishes, so reloading now keeps the edit.
  await expect(saveStatus).toHaveText("Saved");
  await page.reload();
  await expect(scoreName).toHaveValue("Enter Sandman");
});

test("saves before leaving the page, without waiting", async ({ page }) => {
  await page.goto("/me");
  await createTab(page, "Draft");
  await page.getByRole("link", { name: "Open Draft" }).click();

  // Leave right after the edit.
  await page
    .locator(".tu-editor")
    .getByLabel("Score name")
    .fill("Fade to Black");
  await page.getByRole("link", { name: "My tabs", exact: true }).click();

  // My tabs shows the new title, so the save finished before it loaded.
  await expect(
    page.getByRole("link", { name: "Open Fade to Black" }),
  ).toBeVisible();
});
