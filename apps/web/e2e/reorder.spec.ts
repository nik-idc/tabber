import { expect, test, type Page } from "@playwright/test";

/** Creates a tab and names it. New tabs go first in the custom order. */
async function createTab(page: Page, title: string) {
  await page.getByRole("button", { name: "New tab" }).click();
  const card = page.getByRole("article").first();
  const titleInput = card.getByLabel("Title", { exact: true });
  await expect(titleInput).toHaveValue("Untitled tab");
  await titleInput.fill(title);
  await titleInput.press("Enter");
  // The link's label shows the saved title, so this waits for the save.
  await expect(card.getByRole("link", { name: `Open ${title}` })).toBeVisible();
}

/** The tab titles as shown on the page, in order. */
function shownTitles(page: Page) {
  return page
    .getByLabel("Title", { exact: true })
    .evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    );
}

/** The tab titles in their saved custom order, read straight from storage. */
function savedTitles(page: Page) {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open("tabber");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction("tabs").objectStore("tabs").getAll();
          request.onsuccess = () => {
            db.close();
            const tabs = request.result as {
              title: string;
              position: number;
            }[];
            resolve(
              tabs.sort((a, b) => a.position - b.position).map((t) => t.title),
            );
          };
        };
      }),
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/me");
  await createTab(page, "C");
  await createTab(page, "B");
  await createTab(page, "A");
  expect(await shownTitles(page)).toEqual(["A", "B", "C"]);
});

test("reorders tabs with the keyboard", async ({ page }) => {
  await page.getByRole("button", { name: "Move A" }).focus();
  // Each step waits for dnd-kit's screen reader announcement, which is on
  // the page but visually hidden. Moving on too early drops the tab before
  // the move is registered. ("Picked up A." comes first, but is replaced
  // half a second later.)
  await page.keyboard.press("Space");
  await expect(page.getByText("A is now at position 1.")).toBeAttached();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("A is now at position 2.")).toBeAttached();
  await page.keyboard.press("Space");

  await expect.poll(() => shownTitles(page)).toEqual(["B", "A", "C"]);
  await expect.poll(() => savedTitles(page)).toEqual(["B", "A", "C"]);
  await page.reload();
  await expect.poll(() => shownTitles(page)).toEqual(["B", "A", "C"]);
});

test("reorders tabs with the mouse, without opening them", async ({ page }) => {
  const handle = page.getByRole("button", { name: "Move A" });
  const target = page.getByRole("article").nth(2);

  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("Elements aren't visible.");

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 10,
  });
  await page.mouse.up();

  await expect.poll(() => savedTitles(page)).toEqual(["B", "C", "A"]);
  await expect(page).toHaveURL("/me");
});

test("sorts tabs, keeping the sort in the URL", async ({ page }) => {
  await page.getByLabel("Title", { exact: true }).last().fill("Zebra");
  await page.getByLabel("Title", { exact: true }).last().press("Enter");
  await expect(page.getByRole("link", { name: "Open Zebra" })).toBeVisible();

  const sortBy = page.getByLabel("Sort by");

  await sortBy.selectOption("Last edited");
  await expect(page).toHaveURL("/me?sort=edited");
  await expect.poll(() => shownTitles(page)).toEqual(["Zebra", "A", "B"]);
  // Dragging only makes sense in the custom order.
  await expect(page.getByRole("button", { name: /^Move / })).toHaveCount(0);

  await sortBy.selectOption("Title A–Z");
  await expect(page).toHaveURL("/me?sort=title");
  await expect.poll(() => shownTitles(page)).toEqual(["A", "B", "Zebra"]);

  await page.reload();
  await expect(sortBy).toHaveValue("title");

  await sortBy.selectOption("Custom order");
  await expect.poll(() => shownTitles(page)).toEqual(["A", "B", "Zebra"]);
});
