import { expect, test } from "@playwright/test";
import { createAccount } from "./account-helpers";
import { createTab, setVisibility } from "./tab-helpers";

test("a deleted account tab can be restored, then deleted forever", async ({
  page,
  browser,
}) => {
  await createAccount(page);
  await page.goto("/me");
  await createTab(page, "Riff");
  await page.getByRole("link", { name: "Open Riff" }).click();
  await expect(page).toHaveURL(/\/tab\//);
  const tabUrl = page.url();
  // Shared, so it'd open for anyone, if it weren't in the trash.
  await setVisibility(page, "unlisted");
  await page.goto("/me");

  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Moved Riff to the trash")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Riff" })).toBeHidden();

  // For everyone else, it's gone.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(tabUrl);
  await expect(
    visitor.getByRole("heading", { name: "Tab not found" }),
  ).toBeVisible();

  // Its owner can still open it, and restore it from there.
  await page.goto(tabUrl);
  await expect(page.getByText("This tab is in the trash.")).toBeVisible();
  await expect(
    page.getByText("Will be deleted forever in 30 days."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByLabel("Who can open this tab")).toHaveValue(
    "unlisted",
  );
  await visitor.reload();
  await expect(visitor.getByText("View only")).toBeVisible();

  // Deleted again, then restored from the trash page.
  await page.goto("/me");
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("link", { name: "Trash (1)" }).click();
  await expect(page).toHaveURL("/trash");
  const card = page.getByRole("article");
  await expect(card).toContainText("Riff");
  await expect(card).toContainText("Will be deleted forever in 30 days");
  await card.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("The trash is empty.")).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "My tabs" }).click();
  await expect(page.getByRole("link", { name: "Open Riff" })).toBeVisible();

  // Deleted forever: after "No", it's still there; after "Yes", it's gone.
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("link", { name: "Trash (1)" }).click();
  await card.getByRole("button", { name: "Delete forever" }).click();
  await page.getByRole("button", { name: "No" }).click();
  await expect(card).toContainText("Riff");
  await card.getByRole("button", { name: "Delete forever" }).click();
  await expect(page.getByText('Delete "Riff" forever?')).toBeVisible();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(page.getByText("The trash is empty.")).toBeVisible();

  await page.goto(tabUrl);
  await expect(
    page.getByRole("heading", { name: "Tab not found" }),
  ).toBeVisible();
});

test("restoring all and deleting all, for this browser's tabs", async ({
  page,
}) => {
  await page.goto("/me");
  await createTab(page, "One");
  await createTab(page, "Two");
  const deleteBoth = async () => {
    for (const title of ["One", "Two"]) {
      await page
        .getByRole("article")
        .filter({ has: page.getByRole("link", { name: `Open ${title}` }) })
        .getByRole("button", { name: "Delete" })
        .click();
    }
    await expect(page.getByText("No tabs yet")).toBeVisible();
  };
  await deleteBoth();

  await page.getByRole("link", { name: "Trash (2)" }).click();
  const titles = page.getByRole("article").getByRole("heading");
  // The last one deleted comes first.
  await expect(titles).toHaveText(["Two", "One"]);
  await page.getByLabel("Sort by").selectOption("title");
  await expect(titles).toHaveText(["One", "Two"]);

  await page.getByRole("button", { name: "Restore all" }).click();
  await expect(page.getByText("The trash is empty.")).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "My tabs" }).click();
  await expect(page.getByRole("article")).toHaveCount(2);

  await deleteBoth();
  await page.getByRole("link", { name: "Trash (2)" }).click();
  // "Delete all" asks in place of the buttons. "No" brings them back.
  await page.getByRole("button", { name: "Delete all" }).click();
  await expect(page.getByText("Delete 2 tabs forever?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Restore all" })).toBeHidden();
  await page.getByRole("button", { name: "No" }).click();
  await expect(page.getByRole("button", { name: "Delete all" })).toBeFocused();
  await expect(titles).toHaveCount(2);

  await page.getByRole("button", { name: "Delete all" }).click();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(page.getByText("The trash is empty.")).toBeVisible();

  // Still empty after a reload: the tabs are gone from the browser.
  await page.reload();
  await expect(page.getByText("The trash is empty.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete all" })).toBeHidden();
  // No count next to the title when the trash is empty.
  await expect(
    page.getByRole("heading", { name: "Trash", exact: true }),
  ).toBeVisible();
});
