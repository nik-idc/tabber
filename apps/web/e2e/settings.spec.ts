import { expect, test, type Locator, type Page } from "@playwright/test";

/** An element's background color, as the browser computes it. */
function background(element: Locator) {
  return element.evaluate((node) => getComputedStyle(node).backgroundColor);
}

/**
 * Picks a theme by clicking its card, as a user does. The radio button inside
 * is hidden under the card, so Playwright's `check()` can't click it.
 */
async function pickTheme(page: Page, group: string, name: string) {
  const themes = page.getByRole("group", { name: group });
  await themes.getByText(name, { exact: true }).click();
  await expect(themes.getByLabel(name)).toBeChecked();
}

/** The page's background color. */
function pageBackground(page: Page) {
  return background(page.locator("html"));
}

// The `--light-page` and `--dark-page` colors in `src/theme/themes.css`.
const LIGHT = "rgb(255, 255, 255)";
const DAWN = "rgb(238, 244, 252)";
const DARK = "rgb(27, 27, 31)";
const MIDNIGHT = "rgb(15, 23, 42)";

test("the mode changes at once and survives a reload", async ({ page }) => {
  // Make the system dark, so picking Light is a visible change.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/me");
  await page.getByRole("link", { name: "Settings" }).click();

  const modes = page.getByRole("group", { name: "Mode" });
  await expect(modes.getByLabel("System")).toBeChecked();
  expect(await pageBackground(page)).toBe(DARK);

  await modes.getByLabel("Light").check();
  expect(await pageBackground(page)).toBe(LIGHT);

  await page.reload();
  await expect(modes.getByLabel("Light")).toBeChecked();
  expect(await pageBackground(page)).toBe(LIGHT);
});

test("System follows the device's setting", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  expect(await pageBackground(page)).toBe(LIGHT);

  // The device switches to dark while the page is open.
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await pageBackground(page)).toBe(DARK);

  // A picked mode ignores the device.
  const modes = page.getByRole("group", { name: "Mode" });
  await modes.getByLabel("Light").check();
  expect(await pageBackground(page)).toBe(LIGHT);

  // Back to System, also after a reload.
  await modes.getByLabel("System").check();
  expect(await pageBackground(page)).toBe(DARK);
  await page.reload();
  expect(await pageBackground(page)).toBe(DARK);
});

test("System shows the picked light or dark theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");

  await pickTheme(page, "Light theme", "Dawn");
  await pickTheme(page, "Dark theme", "Midnight");
  expect(await pageBackground(page)).toBe(DAWN);

  await page.emulateMedia({ colorScheme: "dark" });
  expect(await pageBackground(page)).toBe(MIDNIGHT);

  await page.reload();
  await expect(page.getByLabel("Midnight")).toBeChecked();
  expect(await pageBackground(page)).toBe(MIDNIGHT);
});

test("the editor uses the theme's colors", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/settings");
  await pickTheme(page, "Dark theme", "Midnight");

  await page.getByRole("link", { name: "Tabs", exact: true }).click();
  await page.getByRole("button", { name: "New tab" }).click();
  await page.getByRole("link", { name: "Open Untitled tab" }).click();

  // TabUI's root element blends into the page.
  const editor = page.locator(".tu-editor");
  await expect(editor).toBeVisible();
  expect(await background(editor)).toBe(MIDNIGHT);
});
