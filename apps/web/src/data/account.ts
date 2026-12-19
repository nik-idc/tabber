// Accounts, through the API: sign up, log in, log out, who's logged in, and
// the email links.
import { ACCOUNTS_ENABLED } from "../config";

export interface User {
  id: string;
  username: string;
  email: string;
  createdAt: string;
}

/** A failed request, with the API's message and one message per field. */
export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(
    message: string,
    status: number,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

/** Sends a POST to the API. Throws ApiError if it fails. */
async function post(path: string, body?: unknown): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: "POST",
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Try again later.", 0);
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      message?: unknown;
      errors?: Record<string, string>;
    };
    throw new ApiError(
      typeof data.message === "string"
        ? data.message
        : "Something went wrong. Try again.",
      response.status,
      data.errors,
    );
  }
  return response;
}

/**
 * The logged-in user, or null. Also null when the API can't be reached, so
 * the parts of the app that don't need it keep working.
 */
export async function getCurrentUser(): Promise<User | null> {
  if (!ACCOUNTS_ENABLED) return null;
  try {
    // The browser sends the session cookie by itself.
    const response = await fetch("/api/auth/me");
    if (response.ok) return (await response.json()) as User;
    if (response.status !== 401) {
      console.error(`Checking the login failed: HTTP ${response.status}`);
    }
  } catch (error) {
    console.error("Checking the login failed:", error);
  }
  return null;
}

/** Doesn't log in: the API emails a confirmation link first. */
export async function signUp(input: {
  username: string;
  email: string;
  password: string;
}): Promise<void> {
  await post("/auth/signup", input);
}

/** `login` is a username or an email. */
export async function logIn(input: {
  login: string;
  password: string;
}): Promise<User> {
  return (await (await post("/auth/login", input)).json()) as User;
}

export async function logOut(): Promise<void> {
  await post("/auth/logout");
}

/** Confirms the email of the account the link's token belongs to. */
export async function verifyEmail(token: string): Promise<void> {
  await post("/auth/verify-email", { token });
}

/** Asks for a reset link. Succeeds whether or not the email has an account. */
export async function requestPasswordReset(email: string): Promise<void> {
  await post("/auth/forgot-password", { email });
}

/** Sets a new password from a reset link, and logs in. */
export async function resetPassword(input: {
  token: string;
  password: string;
}): Promise<User> {
  return (await (await post("/auth/reset-password", input)).json()) as User;
}
