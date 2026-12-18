import { z } from "zod";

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
  .min(3, "Use at least 3 characters.")
  .max(30, "Use at most 30 characters.")
  .regex(/^[a-z0-9_-]+$/, "Use only letters, digits, - and _.")
  .refine((name) => !RESERVED_USERNAMES.has(name), "This username is taken.");

// The HTML standard's email rule, the same one `<input type="email">` uses.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Use at most 254 characters.")
  .regex(z.regexes.html5Email, "Enter a valid email address.");

// Never trimmed: spaces can be part of a password. The upper limit keeps
// hashing time in check.
const password = z
  .string()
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
