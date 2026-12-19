import { expect, test, type Page } from "@playwright/test";
import { linkInEmail } from "./mail";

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

type User = ReturnType<typeof newUser>;

// `exact`: otherwise "Email" would also match "Username or email", and
// "Password" the "Show password" button.
async function signUp(page: Page, user: User) {
  await page.goto("/signup");
  await page.getByLabel("Username").fill(user.username);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign up" }).click();
}

/** Waits for sign-up to finish, before the test moves on. */
async function expectCheckEmail(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
}

async function logIn(page: Page, login: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username or email").fill(login);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

/** Signs up, confirms the email, and logs in. */
async function createAccount(page: Page, user: User = newUser()) {
  await signUp(page, user);
  await page.goto(
    await linkInEmail(user.email, "Confirm your email for Tabber"),
  );
  await expect(
    page.getByRole("heading", { name: "Email confirmed" }),
  ).toBeVisible();
  await logIn(page, user.username, user.password);
  await expect(accountButton(page, user.username)).toBeVisible();
  return user;
}

test("sign up, confirm the email, log out, and log back in", async ({
  page,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  await expect(page.getByText(user.email)).toBeVisible();

  await page.goto(
    await linkInEmail(user.email, "Confirm your email for Tabber"),
  );
  await expect(
    page.getByRole("heading", { name: "Email confirmed" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Log in" }).first().click();
  await page.getByLabel("Username or email").fill(user.email.toUpperCase());
  const password = page.getByLabel("Password", { exact: true });
  await password.fill(user.password);
  // The eye button shows the password, and hides it again.
  const showPassword = page.getByRole("button", { name: "Show password" });
  await showPassword.click();
  await expect(password).toHaveAttribute("type", "text");
  await showPassword.click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/me$/);
  await expect(accountButton(page, user.username)).toHaveText(user.username[0]);

  // The session cookie keeps you logged in.
  await page.reload();
  await expect(accountButton(page, user.username)).toBeVisible();

  await logOut(page, user.username);
  await expect(accountButton(page, user.username)).toBeHidden();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Log in" }),
  ).toBeVisible();
});

test("logging in before confirming sends a new link", async ({ page }) => {
  const user = newUser();
  await signUp(page, user);
  const firstLink = await linkInEmail(
    user.email,
    "Confirm your email for Tabber",
  );

  await logIn(page, user.username, user.password);
  await expect(page.getByRole("alert")).toHaveText(/Confirm your email first/);
  await expect
    .poll(() => linkInEmail(user.email, "Confirm your email for Tabber"))
    .not.toBe(firstLink);

  // The first link stopped working when the new one was sent.
  await page.goto(firstLink);
  await expect(
    page.getByRole("heading", { name: "This link doesn't work" }),
  ).toBeVisible();
});

test("says when a username is taken", async ({ page }) => {
  const user = newUser();
  await signUp(page, user);
  await expectCheckEmail(page);
  await signUp(page, { ...newUser(), username: user.username });
  await expect(page.getByText("This username is taken.")).toBeVisible();
  await expect(page.getByLabel("Username")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
});

test("fields show problems as soon as you leave them", async ({ page }) => {
  await page.goto("/signup");
  const username = page.getByLabel("Username");
  await username.fill("n!");
  // No error while typing for the first time...
  await expect(page.getByText("Use at least 3 characters.")).toBeHidden();
  // ...but as soon as you leave the field.
  await page.getByLabel("Email", { exact: true }).focus();
  await expect(page.getByText("Use at least 3 characters.")).toBeVisible();
  await expect(username).toHaveAttribute("aria-invalid", "true");

  // From then on it follows your typing, and goes away once it's fixed.
  await username.fill("nik!");
  await expect(
    page.getByText("Use only letters, digits, - and _."),
  ).toBeVisible();
  await username.fill("nik");
  await expect(username).not.toHaveAttribute("aria-invalid");

  // Sending shows every remaining problem and focuses the first one. The
  // click comes straight from a field whose error appears as you leave it,
  // which must not move the button away from under the pointer.
  await page.getByLabel("Email", { exact: true }).fill("nik@");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByText("Enter a password.")).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toBeFocused();
  await expect(page).toHaveURL(/\/signup$/);
});

test("signing up with a used email looks like any sign-up", async ({
  page,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectCheckEmail(page);
  await signUp(page, { ...newUser(), email: user.email });
  await expectCheckEmail(page);
  // The email's owner hears about it.
  await linkInEmail(user.email, "Sign-up attempt on Tabber");
});

test("refuses a wrong password", async ({ page }) => {
  const user = await createAccount(page);
  await logOut(page, user.username);
  await page.goto("/login");
  await page.getByLabel("Username or email").fill(user.username);
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("wrong password");
  await page.getByRole("button", { name: "Show password" }).click();
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Wrong username, email, or password.",
  );
  // Sending the form hid the password again.
  await expect(password).toHaveAttribute("type", "password");
});

test("forgot password: reset it by email and log in", async ({ page }) => {
  const user = await createAccount(page);
  await logOut(page, user.username);

  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();

  await page.goto(await linkInEmail(user.email, "Reset your Tabber password"));
  await page.getByLabel("New password").fill("a new password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/me$/);
  await expect(accountButton(page, user.username)).toBeVisible();

  // The old password no longer works; the new one does.
  await logOut(page, user.username);
  await logIn(page, user.username, user.password);
  await expect(page.getByRole("alert")).toBeVisible();
  await logIn(page, user.username, "a new password");
  await expect(accountButton(page, user.username)).toBeVisible();
});

test("a used reset link says so", async ({ page }) => {
  const user = await createAccount(page);
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByRole("button", { name: "Send link" }).click();
  const link = await linkInEmail(user.email, "Reset your Tabber password");

  const saveNewPassword = async (password: string) => {
    await page.goto(link);
    await page.getByLabel("New password").fill(password);
    await page.getByRole("button", { name: "Save password" }).click();
  };
  await saveNewPassword("a new password");
  await expect(page).toHaveURL(/\/me$/);
  await saveNewPassword("another password");
  await expect(page.getByRole("alert")).toHaveText(
    "This link has expired or was already used.",
  );
});

test("the account menu shows the username and closes with Escape", async ({
  page,
}) => {
  const user = await createAccount(page);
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
  await createAccount(page);
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/me$/);
  }
});
