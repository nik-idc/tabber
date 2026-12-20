import { expect, test, type Page } from "@playwright/test";
import {
  accountButton,
  createAccount,
  logOut,
  newUser,
} from "./account-helpers";
import { createTab, setVisibility } from "./tab-helpers";

/**
 * A test picture, drawn by the browser: a PNG, wider than tall, with a red
 * left half and a blue right half.
 */
async function testPicture(page: Page) {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 400;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas");
    context.fillStyle = "red";
    context.fillRect(0, 0, 300, 400);
    context.fillStyle = "blue";
    context.fillRect(300, 0, 300, 400);
    return canvas.toDataURL("image/png");
  });
  return {
    name: "picture.png",
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1], "base64"),
  };
}

/** Opens a tab from My tabs and picks who can open it. */
async function shareTab(page: Page, title: string, visibility: string) {
  await page.goto("/me");
  await page.getByRole("link", { name: `Open ${title}` }).click();
  await setVisibility(page, visibility);
}

test("sign-up says whether the username is free while you type", async ({
  page,
}) => {
  const taken = await createAccount(page);
  await logOut(page, taken.username);

  await page.goto("/signup");
  const username = page.getByLabel("Username");
  // Capitals don't matter: usernames are saved in lowercase.
  await username.fill(taken.username.toUpperCase());
  await expect(page.getByText("This username is taken.")).toBeVisible();
  await username.fill(newUser().username);
  await expect(page.getByText("Available.")).toBeVisible();
});

test("set a picture and display name, and show public tabs on the profile", async ({
  page,
}) => {
  const user = await createAccount(page);

  // Settings: display name.
  await page.goto("/settings");
  await page.getByLabel("Display name").fill("  Test Person ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  // Settings: picture. Picking a file opens the cropper, in a dialog.
  await page
    .locator('input[type="file"]')
    .setInputFiles(await testPicture(page));
  const dialog = page.getByRole("dialog", { name: "Edit picture" });
  const frame = dialog.getByRole("img", { name: "Picture position" });
  await expect(frame).toBeVisible();
  // Move it with the keyboard and the mouse, and zoom in.
  await frame.focus();
  await frame.press("ArrowRight");
  const box = await frame.boundingBox();
  if (!box) throw new Error("The frame has no size.");
  await page.mouse.move(box.x + 128, box.y + 128);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 128);
  await page.mouse.up();
  await dialog.getByLabel("Zoom", { exact: true }).fill("2");
  await dialog.getByRole("button", { name: "Zoom out" }).click();
  await dialog.getByRole("button", { name: "Save picture" }).click();

  // The dialog closes, and the header shows the picture.
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Change picture" }),
  ).toBeVisible();
  const headerPicture = accountButton(page, user.username).locator("img");
  await expect(headerPicture).toHaveAttribute("src", /\/api\/files\/avatars\//);
  // It loads: a 256px square.
  await expect
    .poll(() =>
      headerPicture.evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBe(256);

  // Three tabs; only the public one goes on the profile.
  await page.goto("/me");
  await createTab(page, "Private song");
  await createTab(page, "Unlisted song");
  await createTab(page, "Public song");
  await shareTab(page, "Unlisted song", "unlisted");
  await shareTab(page, "Public song", "public");

  // The account menu links to the profile.
  await accountButton(page, user.username).click();
  await page.getByRole("link", { name: "Your profile" }).click();
  await expect(page).toHaveURL(new RegExp(`/u/${user.username}$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "Test Person" }),
  ).toBeVisible();
  await expect(page.getByText(`@${user.username}`)).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit profile" })).toBeVisible();
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Public song");

  // Logged out, the tab page links back to the profile, with the picture.
  const tabUrl = await cards.getByRole("link").getAttribute("href");
  await logOut(page, user.username);
  await page.goto(tabUrl ?? "");
  const sharedBy = page.getByRole("link", { name: user.username });
  await expect(sharedBy.locator("img")).toBeVisible();
  await sharedBy.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Test Person" }),
  ).toBeVisible();
  // Someone else's profile can't be edited.
  await expect(page.getByRole("link", { name: "Edit profile" })).toBeHidden();
});

test("rotating turns the saved picture, both ways; Escape cancels", async ({
  page,
}) => {
  const user = await createAccount(page);
  await page.goto("/settings");
  const fileInput = page.locator('input[type="file"]');
  const dialog = page.getByRole("dialog", { name: "Edit picture" });

  // Escape closes the dialog without saving.
  await fileInput.setInputFiles(await testPicture(page));
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Upload picture" }),
  ).toBeVisible();

  // Left, left, right: a quarter turn left in all. The picture's red left
  // half ends up at the bottom.
  await fileInput.setInputFiles(await testPicture(page));
  await dialog.getByRole("button", { name: "Rotate left" }).click();
  await dialog.getByRole("button", { name: "Rotate left" }).click();
  await dialog.getByRole("button", { name: "Rotate right" }).click();
  await dialog.getByRole("button", { name: "Save picture" }).click();
  await expect(dialog).toBeHidden();

  // Reads the saved picture's colors at its top and bottom middle.
  const picture = accountButton(page, user.username).locator("img");
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(256);
  const colors = await picture.evaluate((img: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas");
    context.drawImage(img, 0, 0);
    const color = (y: number) => {
      const [red, , blue] = context.getImageData(128, y, 1, 1).data;
      return red > blue ? "red" : "blue";
    };
    return { top: color(10), bottom: color(245) };
  });
  expect(colors).toEqual({ top: "blue", bottom: "red" });
});

test("removing the picture brings back the default one", async ({ page }) => {
  const user = await createAccount(page);
  await page.goto("/settings");
  await page
    .locator('input[type="file"]')
    .setInputFiles(await testPicture(page));
  await page.getByRole("button", { name: "Save picture" }).click();
  const button = accountButton(page, user.username);
  await expect(button.locator("img")).toBeVisible();

  await page.getByRole("button", { name: "Remove" }).click();
  await expect(button.locator("img")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Upload picture" }),
  ).toBeVisible();
});

test("an unknown user's profile says so", async ({ page }) => {
  await page.goto("/u/nobody_here");
  await expect(
    page.getByRole("heading", { name: "User not found" }),
  ).toBeVisible();
});
