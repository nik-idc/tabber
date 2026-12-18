import type { Request } from "express";

/** The user fields the API sends to the account's owner. Never the hash. */
export const AUTH_USER_FIELDS = {
  id: true,
  username: true,
  email: true,
  createdAt: true,
} as const;

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  createdAt: Date;
}

/** A request that passed `AuthGuard`. */
export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}
