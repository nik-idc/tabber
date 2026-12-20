// Signing up and logging in, for tests that need an account.
import { expect, type Page } from "@playwright/test";
import { linkInEmail } from "./mail";

/** A user nobody has taken yet. Tests share one database. */
export function newUser() {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return {
    username: `user_${id}`,
    email: `${id}@example.com`,
    password: "a long password",
  };
}

/** The header's account button. Its name includes the username. */
export function accountButton(page: Page, username: string) {
  return page
    .getByRole("banner")
    .getByRole("button", { name: `Account: ${username}` });
}

/**
 * Waits until the logout has finished. A `page.goto` right after the click
 * would cancel the request and leave you logged in.
 */
export async function logOut(page: Page, username: string) {
  await accountButton(page, username).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(accountButton(page, username)).toBeHidden();
}

export type User = ReturnType<typeof newUser>;

// `exact`: otherwise "Email" would also match "Username or email", and
// "Password" the "Show password" button.
export async function signUp(page: Page, user: User) {
  await page.goto("/signup");
  await page.getByLabel("Username").fill(user.username);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign up" }).click();
}

/** Waits for sign-up to finish, before the test moves on. */
export async function expectCheckEmail(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
}

export async function logIn(page: Page, login: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username or email").fill(login);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

/** Signs up, confirms the email, and logs in. */
export async function createAccount(page: Page, user: User = newUser()) {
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
