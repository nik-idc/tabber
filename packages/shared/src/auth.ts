// The rules for account forms. The API checks requests with them, and the web
// app checks each field as the user types, so both show the same messages.
// Only each field's first problem is shown, so the order of checks matters.

import { z } from "zod";
// The package can import itself by name (through `exports`), unlike between
// files directly (see tsconfig.json).
import { MAX_DISPLAY_NAME_LENGTH } from "@tabber/shared/users";

/**
 * Names that could pass for Tabber's staff. Profile URLs start with `/u/`, so
 * no name clashes with a route; this list only prevents impersonation.
 */
const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "moderator",
  "root",
  "support",
  "system",
  "tabber",
]);

// `trim()` and `toLowerCase()` change the value first; the checks after them
// run on the result.
const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter a username.")
  .min(3, "Use at least 3 characters.")
  .max(30, "Use at most 30 characters.")
  .regex(/^[a-z0-9_-]+$/, "Use only letters, digits, - and _.")
  .refine((name) => !RESERVED_USERNAMES.has(name), "This username is taken.");

// The HTML standard's email rule, the same one `<input type="email">` uses.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter your email.")
  .max(254, "Use at most 254 characters.")
  .regex(z.regexes.html5Email, "Enter a valid email address.");

// Never trimmed: spaces can be part of a password. The upper limit keeps
// hashing time in check.
const password = z
  .string()
  .min(1, "Enter a password.")
  .min(8, "Use at least 8 characters.")
  .max(128, "Use at most 128 characters.");

export const signupSchema = z.object({ username, email, password });
export type SignupInput = z.output<typeof signupSchema>;

export const loginSchema = z.object({
  // A username or an email.
  login: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter your username or email.")
    .max(254, "Use at most 254 characters."),
  password: z
    .string()
    .min(1, "Enter your password.")
    .max(128, "Use at most 128 characters."),
});
export type LoginInput = z.output<typeof loginSchema>;

// The token from an email link. Real ones are 43 characters.
const token = z.string().min(1, "This link is incomplete.").max(100);

export const verifyEmailSchema = z.object({ token });
export type VerifyEmailInput = z.output<typeof verifyEmailSchema>;

export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordInput = z.output<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({ token, password });
export type ResetPasswordInput = z.output<typeof resetPasswordSchema>;

// Optional: an empty name removes it (null). Control characters, like line
// breaks, are refused.
export const updateAccountSchema = z.object({
  displayName: z
    .string()
    .trim()
    .max(
      MAX_DISPLAY_NAME_LENGTH,
      `Use at most ${MAX_DISPLAY_NAME_LENGTH} characters.`,
    )
    .regex(/^\P{Cc}*$/u, "Use only letters, digits, and symbols.")
    .transform((name) => name || null),
});
export type UpdateAccountInput = z.output<typeof updateAccountSchema>;

/** Checks one username with the sign-up rules. */
export const usernameSchema = username;
