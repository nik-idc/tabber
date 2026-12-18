import { expect, test, type Page } from "@playwright/test";

/** A user nobody has taken yet. Tests share one database. */
function newUser() {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return {
    username: `user_${id}`,
    email: `${id}@example.com`,
    password: "a long password",
  };
}

/** The header's account button. Its name includes the username. */
function accountButton(page: Page, username: string) {
  return page
    .getByRole("banner")
    .getByRole("button", { name: `Account: ${username}` });
}

async function logOut(page: Page, username: string) {
  await accountButton(page, username).click();
  await page.getByRole("button", { name: "Log out" }).click();
}

async function signUp(page: Page, user: ReturnType<typeof newUser>) {
  await page.goto("/signup");
  await page.getByLabel("Username").fill(user.username);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign up" }).click();
}

test("sign up, log out, and log back in", async ({ page }) => {
  const user = newUser();
  const header = page.getByRole("banner");

  await signUp(page, user);
  await expect(page).toHaveURL(/\/me$/);
  await expect(accountButton(page, user.username)).toHaveText(user.username[0]);

  // The session cookie keeps you logged in.
  await page.reload();
  await expect(accountButton(page, user.username)).toBeVisible();

  await logOut(page, user.username);
  await expect(accountButton(page, user.username)).toBeHidden();

  await header.getByRole("link", { name: "Log in" }).click();
  await page.getByLabel("Username or email").fill(user.email.toUpperCase());
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/me$/);
  await expect(accountButton(page, user.username)).toBeVisible();
});

test("says which field needs fixing", async ({ page, browser }) => {
  const user = newUser();
  await signUp(page, user);
  await expect(page).toHaveURL(/\/me$/);

  // Someone else, in a separate browser session, tries the same username.
  const other = await (await browser.newContext()).newPage();
  await signUp(other, { ...newUser(), username: user.username });
  await expect(other.getByText("This username is taken.")).toBeVisible();
  await expect(other.getByLabel("Username")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
});

test("refuses a wrong password", async ({ page }) => {
  const user = newUser();
  await signUp(page, user);
  await logOut(page, user.username);

  await page.goto("/login");
  await page.getByLabel("Username or email").fill(user.username);
  await page.getByLabel("Password").fill("wrong password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Wrong username, email, or password.",
  );
});

test("the account menu shows the username and closes with Escape", async ({
  page,
}) => {
  const user = newUser();
  await signUp(page, user);
  const button = accountButton(page, user.username);
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("banner").getByText(user.username)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();
  await expect(page.getByRole("button", { name: "Log out" })).toBeHidden();
});

test("login and sign-up pages send logged-in users to their tabs", async ({
  page,
}) => {
  await signUp(page, newUser());
  await expect(page).toHaveURL(/\/me$/);
  await page.goto("/login");
  await expect(page).toHaveURL(/\/me$/);
});
