import { expect, test } from "@playwright/test";

test("shows a not-found page for unknown URLs", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Go home" }).click();
  await expect(page.getByRole("heading", { name: "My tabs" })).toBeVisible();
});
