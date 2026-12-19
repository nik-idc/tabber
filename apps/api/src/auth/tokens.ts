import { createHash, randomBytes } from "node:crypto";

/**
 * A new random token, for a session cookie or an email link. 32 random bytes:
 * far too many combinations to guess.
 */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The database keeps only this hash, never the token itself. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
