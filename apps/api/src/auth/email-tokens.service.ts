import { Injectable } from "@nestjs/common";
import { EmailTokenPurpose } from "../generated/prisma/enums.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { hashToken, newToken } from "./tokens.js";

const HOUR_MS = 60 * 60 * 1000;

/** How long each kind of link works. */
const LIFETIME_MS: Record<EmailTokenPurpose, number> = {
  VERIFY_EMAIL: 24 * HOUR_MS,
  // Short, because the link is as good as the password.
  RESET_PASSWORD: HOUR_MS,
};

/** The one-time tokens in email links. */
@Injectable()
export class EmailTokensService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Makes a token without saving it: the token for the link, and the row to
   * save. For saving it together with a new user.
   */
  prepare(purpose: EmailTokenPurpose) {
    const token = newToken();
    const row = {
      tokenHash: hashToken(token),
      purpose,
      expiresAt: new Date(Date.now() + LIFETIME_MS[purpose]),
    };
    return { token, row };
  }

  /**
   * Makes and saves a token, and returns it for the link. Older tokens of the
   * same kind for this user stop working, so only the newest link works.
   */
  async create(userId: string, purpose: EmailTokenPurpose): Promise<string> {
    const { token, row } = this.prepare(purpose);
    await this.prisma.$transaction([
      this.prisma.emailToken.deleteMany({ where: { userId, purpose } }),
      this.prisma.emailToken.create({ data: { ...row, userId } }),
    ]);
    return token;
  }

  /**
   * Uses up a token. Returns its user, or null if the token is unknown,
   * expired, or meant for something else.
   */
  async consume(
    token: string,
    purpose: EmailTokenPurpose,
  ): Promise<string | null> {
    const where = {
      tokenHash: hashToken(token),
      purpose,
      expiresAt: { gt: new Date() },
    };
    const found = await this.prisma.emailToken.findFirst({ where });
    if (!found) return null;
    // If two requests use the link at once, both may find the row, but only
    // one of them deletes it (count 1). The other gets 0 and fails.
    const { count } = await this.prisma.emailToken.deleteMany({ where });
    return count === 1 ? found.userId : null;
  }
}
