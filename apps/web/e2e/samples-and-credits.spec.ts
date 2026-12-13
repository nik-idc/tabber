import { expect, test } from "@playwright/test";

test("the tab page downloads the guitar samples", async ({ page }) => {
  await page.goto("/me");
  await page.getByRole("button", { name: "New tab" }).click();

  // Start waiting before the click, so the download can't be missed. A new
  // tab is a clean electric guitar.
  const samplePromise = page.waitForResponse((response) =>
    response.url().endsWith("/samples/fluidr3/clean-electric-B3.wav"),
  );
  await page.getByRole("link", { name: "Open Untitled tab" }).click();

  const sample = await samplePromise;
  expect(sample.status()).toBe(200);
  expect(sample.headers()["content-type"]).toMatch(/^audio\//);
});

test("the Credits page shows the FluidR3 copyright and license", async ({
  page,
}) => {
  await page.goto("/me");
  await page.getByRole("link", { name: "Credits" }).click();

  await expect(page.getByRole("heading", { name: "Credits" })).toBeVisible();
  await expect(
    page.getByText("Copyright (c) 2000-2002, 2008 Frank Wen"),
  ).toBeVisible();
  await expect(page.getByText("Permission is hereby granted")).toBeVisible();

  // The license file ships next to the samples too.
  const copying = await page.request.get("/samples/fluidr3/COPYING");
  expect(await copying.text()).toContain("Frank Wen");
});
