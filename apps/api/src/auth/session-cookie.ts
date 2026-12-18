import type { CookieOptions, Response } from "express";

export const SESSION_COOKIE = "session";

const COOKIE_OPTIONS: CookieOptions = {
  // Page JavaScript can't read it, so injected scripts can't steal it.
  httpOnly: true,
  // HTTPS only. Browsers make an exception for http://localhost.
  secure: true,
  // Not sent with most requests that other sites start (CSRF protection).
  sameSite: "lax",
  path: "/",
};

export function setSessionCookie(
  response: Response,
  token: string,
  expiresAt: Date,
) {
  response.cookie(SESSION_COOKIE, token, {
    ...COOKIE_OPTIONS,
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: Response) {
  response.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
}
