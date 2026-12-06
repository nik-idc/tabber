import { expect, test } from "@playwright/test";

test("creates, edits, and deletes tabs, keeping them across reloads", async ({
  page,
}) => {
  await page.goto("/me");
  await expect(page.getByText("No tabs yet")).toBeVisible();

  const newTab = page.getByRole("button", { name: "New tab" });
  await newTab.click();
  await expect(page.getByText("1 tab", { exact: true })).toBeVisible();
  await newTab.click();
  await expect(page.getByText("2 tabs", { exact: true })).toBeVisible();

  await page.reload();
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(2);

  // Inputs save on Enter.
  const card = cards.first();
  await card.getByLabel("Artist", { exact: true }).fill("Metallica");
  await card.getByLabel("Artist", { exact: true }).press("Enter");
  await card.getByLabel("Title", { exact: true }).fill("Enter Sandman");
  await card.getByLabel("Title", { exact: true }).press("Enter");

  // The card's link shows the saved title, so once it changes, both saves are
  // done. Saves run in order.
  await expect(
    card.getByRole("link", { name: "Open Enter Sandman" }),
  ).toBeVisible();
  await page.reload();
  await expect(card.getByLabel("Title", { exact: true })).toHaveValue(
    "Enter Sandman",
  );
  await expect(card.getByLabel("Artist", { exact: true })).toHaveValue(
    "Metallica",
  );

  // Escape undoes an edit.
  await cards.first().getByLabel("Title", { exact: true }).fill("Oops");
  await cards.first().getByLabel("Title", { exact: true }).press("Escape");
  await expect(cards.first().getByLabel("Title", { exact: true })).toHaveValue(
    "Enter Sandman",
  );

  // A double-click on Delete doesn't also answer the prompt.
  await cards.first().getByRole("button", { name: "Delete" }).dblclick();
  await expect(cards).toHaveCount(2);
  await page.keyboard.press("Escape");

  // "No" cancels a delete.
  await cards.first().getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText('Delete tab "Enter Sandman"?')).toBeVisible();
  await page.getByRole("button", { name: "No" }).click();
  await expect(cards).toHaveCount(2);

  // "Yes" deletes.
  await cards.first().getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(cards).toHaveCount(1);

  await page.reload();
  await expect(cards).toHaveCount(1);
  await expect(cards.first().getByLabel("Title", { exact: true })).toHaveValue(
    "Untitled tab",
  );
});

test("opens a tab by clicking its card, but not its inputs", async ({
  page,
}) => {
  await page.goto("/me");
  await page.getByRole("button", { name: "New tab" }).click();
  const card = page.getByRole("article");

  await card.getByLabel("Title", { exact: true }).click();
  await expect(page).toHaveURL("/me");

  // Anywhere else on the card opens the tab.
  await card.click({ position: { x: 8, y: 8 } });
  await expect(page).toHaveURL(/\/tab\/[\w-]+$/);
});
