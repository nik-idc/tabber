import { expect, test, type Download, type Page } from "@playwright/test";

/** Creates a tab from My tabs, opens it, and names its score. */
async function createAndOpenTab(page: Page, title: string) {
  await page.goto("/me");
  await page.getByRole("button", { name: "New tab" }).click();
  await page.getByRole("link", { name: "Open Untitled tab" }).click();
  await page.locator(".tu-editor").getByLabel("Score name").fill(title);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
}

/**
 * Clicks an export button, saves the file under its own name, and returns
 * its name, path, and text.
 */
async function exportFile(page: Page, button: string) {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: button }).click();
  const download = await downloadPromise;

  const name = download.suggestedFilename();
  // Each test gets its own output folder, so files from runs don't mix.
  const path = test.info().outputPath(name);
  await download.saveAs(path);
  return { name, path, text: await readText(download) };
}

/** Reads a download's text, through Playwright, without Node's `fs`. */
async function readText(download: Download) {
  const bytes: number[] = [];
  for await (const chunk of await download.createReadStream()) {
    bytes.push(...(chunk as Uint8Array));
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** Imports a file from My tabs through the Import button's file picker. */
async function importFile(page: Page, path: string) {
  await page.getByRole("link", { name: "My tabs", exact: true }).click();
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import" }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles(path);
}

test("a TabUI file exported from Tabber imports back unchanged", async ({
  page,
}) => {
  await createAndOpenTab(page, "Enter Sandman");
  const exported = await exportFile(page, "Export TabUI file");
  expect(exported.name).toBe("Enter Sandman.tabui.json");

  await importFile(page, exported.path);

  // A clean import opens the new tab.
  await expect(page).toHaveURL(/\/tab\//);
  await expect(page.locator(".tu-editor").getByLabel("Score name")).toHaveValue(
    "Enter Sandman",
  );

  const reexported = await exportFile(page, "Export TabUI file");
  expect(reexported.text).toBe(exported.text);
});

test("a MusicXML file exported from Tabber imports back", async ({ page }) => {
  await createAndOpenTab(page, "Fade to Black");
  const exported = await exportFile(page, "Export MusicXML");
  expect(exported.name).toBe("Fade to Black.musicxml");

  await importFile(page, exported.path);

  await expect(page).toHaveURL(/\/tab\//);
  await expect(page.locator(".tu-editor").getByLabel("Score name")).toHaveValue(
    "Fade to Black",
  );
});

test("stays on My tabs and lists what a MusicXML import left out", async ({
  page,
}) => {
  await page.goto("/me");
  // A guitar part (tab staff) and a piano part (no tab staff).
  await importFile(page, "e2e/fixtures/guitar-and-piano.musicxml");

  // The drag-and-drop list has its own hidden role="status" element, so
  // find ours by its text.
  const notice = page.getByRole("status").filter({ hasText: "Imported" });
  await expect(notice).toContainText("Imported Guitar and Piano");
  await expect(notice.getByRole("listitem")).not.toHaveCount(0);

  await notice.getByRole("link", { name: "Open Guitar and Piano" }).click();
  await expect(page.locator(".tu-editor").getByLabel("Score name")).toHaveValue(
    "Guitar and Piano",
  );
});

test("shows an error for a file that can't be imported", async ({ page }) => {
  await page.goto("/me");

  // Relative paths start from the folder Playwright runs in (apps/web).
  await importFile(page, "e2e/fixtures/not-a-score.tabui.json");
  await expect(page.getByRole("alert")).toHaveText(
    "This file isn't a TabUI file, or it's damaged.",
  );

  await importFile(page, "e2e/fixtures/notes.txt");
  await expect(page.getByRole("alert")).toContainText("Choose a TabUI file");

  // Nothing was added.
  await expect(page.getByText("No tabs yet.", { exact: false })).toBeVisible();
});
