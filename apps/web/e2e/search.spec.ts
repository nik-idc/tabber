import { expect, test, type Page } from "@playwright/test";

/** Creates a tab on My tabs with a title and an artist. */
async function createTab(page: Page, title: string, artist: string) {
  await page.getByRole("button", { name: "New tab" }).click();
  // New tabs go first in the custom order.
  const card = page.getByRole("article").first();
  await expect(card.getByLabel("Title", { exact: true })).toHaveValue(
    "Untitled tab",
  );
  await card.getByLabel("Title", { exact: true }).fill(title);
  await card.getByLabel("Title", { exact: true }).press("Enter");
  await card.getByLabel("Artist").fill(artist);
  await card.getByLabel("Artist").press("Enter");
  await expect(page.getByRole("link", { name: `Open ${title}` })).toBeVisible();
}

/** Types a search in the header's search box and sends it. */
async function search(page: Page, query: string) {
  const box = page.getByRole("combobox", { name: "Search tabs" });
  await box.fill(query);
  await box.press("Enter");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/me");
  await createTab(page, "Enter Sandman", "Metallica");
  await createTab(page, "Fade to Black", "Metallica");
  await createTab(page, "Halo", "Beyoncé");
});

test("finds tabs by title or artist, with the query in the URL", async ({
  page,
}) => {
  const results = page.getByRole("main").getByRole("listitem");

  await search(page, "sandman");
  await expect(page).toHaveURL(/\/search\?q=sandman$/);
  await expect(results).toHaveText([/Enter Sandman/]);

  // Every word must match, in the title or the artist.
  await search(page, "metallica black");
  await expect(results).toHaveText([/Fade to Black/]);

  // Case and accents don't matter.
  await search(page, "BEYONCE");
  await expect(results).toHaveText([/Halo/]);

  // The results page keeps the search in the box, also after a reload.
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Search tabs" })).toHaveValue(
    "BEYONCE",
  );
  await expect(results).toHaveText([/Halo/]);

  await results.getByRole("link").click();
  await expect(page.locator(".tu-editor").getByLabel("Score name")).toHaveValue(
    "Halo",
  );
  // Other pages show an empty box.
  await expect(page.getByRole("combobox", { name: "Search tabs" })).toHaveValue(
    "",
  );
});

test("says when nothing matches", async ({ page }) => {
  await search(page, "slayer");
  await expect(page.getByText("No tabs match your search.")).toBeVisible();
});

test("opens the search from a button on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(
    page.getByRole("combobox", { name: "Search tabs" }),
  ).toBeHidden();

  await page.getByRole("button", { name: "Search", exact: true }).click();
  // The box opens focused, so you can type right away.
  await expect(
    page.getByRole("combobox", { name: "Search tabs" }),
  ).toBeFocused();
  await page.keyboard.type("halo");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/search\?q=halo$/);
  await expect(
    page.getByRole("combobox", { name: "Search tabs" }),
  ).toBeHidden();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveText([
    /Halo/,
  ]);
});

test.describe("suggestions while typing", () => {
  const suggestions = (page: Page) =>
    page.getByRole("listbox", { name: "Suggestions" }).getByRole("option");

  test("show the best matches first, with the match in bold", async ({
    page,
  }) => {
    await createTab(page, "Black Sabbath", "Black Sabbath");
    const box = page.getByRole("combobox", { name: "Search tabs" });
    await box.fill("black");

    // A title starting with the query beats one that only contains it.
    await expect(suggestions(page)).toHaveText([
      /^Black Sabbath/,
      /^Fade to Black/,
      "See all results (2)",
    ]);
    await expect(box).toHaveAttribute("aria-expanded", "true");
    await expect(suggestions(page).first().locator("mark").first()).toHaveText(
      "Black",
    );
  });

  test("open a tab with the arrow keys and Enter", async ({ page }) => {
    const box = page.getByRole("combobox", { name: "Search tabs" });
    await box.fill("metallica");
    await expect(suggestions(page)).toHaveCount(3);

    await box.press("ArrowDown");
    await box.press("ArrowDown");
    // Focus stays in the box; the highlight moves.
    await expect(box).toBeFocused();
    await expect(suggestions(page).nth(1)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(box).toHaveAttribute(
      "aria-activedescendant",
      (await suggestions(page).nth(1).getAttribute("id")) ?? "",
    );

    await box.press("Enter");
    await expect(
      page.locator(".tu-editor").getByLabel("Score name"),
    ).toHaveValue("Fade to Black");
  });

  test("open a tab with a click", async ({ page }) => {
    await page.getByRole("combobox", { name: "Search tabs" }).fill("halo");
    await suggestions(page).filter({ hasText: "Halo" }).click();
    await expect(
      page.locator(".tu-editor").getByLabel("Score name"),
    ).toHaveValue("Halo");
  });

  test("lead to the results page", async ({ page }) => {
    const box = page.getByRole("combobox", { name: "Search tabs" });
    await box.fill("metallica");
    await suggestions(page).getByText("See all results").click();
    await expect(page).toHaveURL(/\/search\?q=metallica$/);
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(2);
  });

  test("close with Escape, and say when nothing matches", async ({ page }) => {
    const box = page.getByRole("combobox", { name: "Search tabs" });
    await box.fill("halo");
    await expect(suggestions(page)).toHaveCount(2);
    await box.press("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
    // Escape closed the list only; the text stays.
    await expect(box).toHaveValue("halo");

    await box.fill("slayer");
    await expect(page.getByText("No tabs match.")).toBeVisible();
  });
});
