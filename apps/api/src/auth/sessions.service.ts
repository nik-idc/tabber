import { createHash, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { AUTH_USER_FIELDS, type AuthUser } from "./auth-user.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a session lasts. */
export const SESSION_LIFETIME_MS = 30 * DAY_MS;
/** A session used with less than this left is extended to the full lifetime. */
const RENEW_WHEN_LEFT_MS = 15 * DAY_MS;

/** The database keeps only this hash, never the token from the cookie. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface ValidSession {
  user: AuthUser;
  expiresAt: Date;
  /** True when the expiry moved, so the cookie needs the new date too. */
  renewed: boolean;
}

/** Creates, checks, and deletes login sessions. */
@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Starts a session. Returns the token for the cookie. */
  async create(userId: string): Promise<{ token: string; expiresAt: Date }> {
    // 32 random bytes: far too many combinations to guess.
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
    await this.prisma.session.create({
      data: { tokenHash: hashToken(token), userId, expiresAt },
    });
    return { token, expiresAt };
  }

  /** Finds the session for a cookie's token, renewing it if needed. */
  async validate(token: string): Promise<ValidSession | null> {
    const tokenHash = hashToken(token);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: { select: AUTH_USER_FIELDS } },
    });
    if (!session) return null;

    const now = Date.now();
    const timeLeft = session.expiresAt.getTime() - now;
    if (timeLeft <= 0) {
      await this.prisma.session.deleteMany({ where: { tokenHash } });
      return null;
    }
    // Renewing only when half the time is gone saves a database write on
    // every request.
    if (timeLeft < RENEW_WHEN_LEFT_MS) {
      const expiresAt = new Date(now + SESSION_LIFETIME_MS);
      await this.prisma.session.update({
        where: { tokenHash },
        data: { expiresAt },
      });
      return { user: session.user, expiresAt, renewed: true };
    }
    return { user: session.user, expiresAt: session.expiresAt, renewed: false };
  }

  /** Ends a session. Does nothing if it doesn't exist. */
  async delete(token: string): Promise<void> {
    await this.prisma.session.deleteMany({
      where: { tokenHash: hashToken(token) },
    });
  }
}
