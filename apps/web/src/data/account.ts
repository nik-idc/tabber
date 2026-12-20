// Accounts, through the API: sign up, log in, log out, who's logged in, the
// email links, and the user's profile.
import type {
  Account,
  Profile,
  UsernameAvailability,
} from "@tabber/shared/users";
import { ACCOUNTS_ENABLED } from "../config";
import { ApiError, apiRequest } from "./api";

/** The logged-in user. */
export type User = Account;

/** Sends a POST to the API. Throws ApiError if it fails. */
function post(path: string, body?: unknown): Promise<Response> {
  return apiRequest("POST", path, { body });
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

/** Sets or removes (empty) the name shown above the username. */
export async function updateDisplayName(displayName: string): Promise<User> {
  const response = await apiRequest("PATCH", "/account", {
    body: { displayName },
  });
  return (await response.json()) as User;
}

/** Uploads a new profile picture, already cropped (see AvatarCropper). */
export async function uploadAvatar(image: Blob): Promise<User> {
  const response = await apiRequest("PUT", "/account/avatar", {
    raw: image,
  });
  return (await response.json()) as User;
}

export async function removeAvatar(): Promise<User> {
  const response = await apiRequest("DELETE", "/account/avatar");
  return (await response.json()) as User;
}

/** Someone's public profile, or undefined if there's no such user. */
export async function getProfile(
  username: string,
): Promise<Profile | undefined> {
  try {
    const response = await apiRequest(
      "GET",
      `/users/${encodeURIComponent(username)}`,
    );
    return (await response.json()) as Profile;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return undefined;
    throw error;
  }
}

/**
 * Whether a username is free, for the sign-up form. `signal` cancels the
 * request when the user types on. Null if the server couldn't tell, such as
 * when it's offline or too many checks were sent.
 */
export async function isUsernameAvailable(
  username: string,
  signal: AbortSignal,
): Promise<boolean | null> {
  try {
    const response = await fetch(
      `/api/usernames/${encodeURIComponent(username)}/availability`,
      { signal },
    );
    if (!response.ok) return null;
    return ((await response.json()) as UsernameAvailability).available;
  } catch (error) {
    // Cancelled: a newer check replaces this one.
    if (signal.aborted) throw error;
    return null;
  }
}
