import type { Account } from "@tabber/shared/users";
import type { Request } from "express";
import type { FileStorage } from "../storage/file-storage.js";

/** The user fields the API reads for the logged-in user. Never the hash. */
export const AUTH_USER_FIELDS = {
  id: true,
  username: true,
  email: true,
  createdAt: true,
  displayName: true,
  avatarKey: true,
} as const;

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  createdAt: Date;
  displayName: string | null;
  avatarKey: string | null;
}

/** The user as the API sends it to its owner: a picture URL, not a key. */
export function toAccount(
  { avatarKey, createdAt, ...user }: AuthUser,
  files: FileStorage,
): Account {
  return {
    ...user,
    avatarUrl: avatarKey && files.url(avatarKey),
    createdAt: createdAt.toISOString(),
  };
}

/** A request that passed `AuthGuard`. */
export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}
