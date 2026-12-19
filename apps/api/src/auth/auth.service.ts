import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";
import { MailService } from "../mail/mail.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AUTH_USER_FIELDS, type AuthUser } from "./auth-user.js";
import {
  resetPasswordMail,
  signupAttemptMail,
  verifyEmailMail,
} from "./auth-emails.js";
import type {
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  SignupInput,
} from "@tabber/shared/auth";
import { EmailTokensService } from "./email-tokens.service.js";
import { hashPassword, verifyPassword } from "./password.js";

const WRONG_LOGIN = "Wrong username, email, or password.";
const BAD_LINK = "This link has expired or was already used.";

/** Unconfirmed accounts older than this free their username and email. */
const UNCONFIRMED_ACCOUNT_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

function usernameTaken() {
  return new ConflictException({
    message: "This username is taken.",
    errors: { username: "This username is taken." },
  });
}

/**
 * A hash of a password nobody has, made once at startup. Logins for unknown
 * users check against it, so they take as long as logins for real users.
 * Otherwise the response time would reveal which usernames exist.
 */
const DUMMY_HASH = hashPassword("not a real password");

/** Accounts: sign-up, login, and the email links. Sessions are elsewhere. */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly emailTokens: EmailTokensService,
  ) {}

  /**
   * Creates an unconfirmed account and emails a confirmation link.
   *
   * If the email already has an account, nothing is created and its owner
   * gets an email about the attempt instead. The response is the same either
   * way, so sign-up doesn't reveal who has an account. Usernames are public
   * anyway, so a taken one is reported.
   */
  async signup(input: SignupInput): Promise<void> {
    await this.deleteAbandonedAccounts(input);
    const existing = await this.prisma.user.findMany({
      where: { OR: [{ username: input.username }, { email: input.email }] },
      select: { username: true },
    });
    if (existing.some((user) => user.username === input.username)) {
      throw usernameTaken();
    }

    // Hashed in both cases, so both take the same time.
    const passwordHash = await hashPassword(input.password);
    if (existing.length > 0) {
      this.mail.sendInBackground(signupAttemptMail(input.email));
      return;
    }

    const token = this.emailTokens.prepare("VERIFY_EMAIL");
    try {
      await this.prisma.user.create({
        data: {
          username: input.username,
          email: input.email,
          passwordHash,
          // Creates the token row together with the user.
          emailTokens: { create: token.row },
        },
      });
    } catch (error) {
      // P2002: a unique column clashed. Happens when two sign-ups with the
      // same name arrive at the same moment, after both passed the checks.
      // Answers like the checks above would have.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const nameTaken = await this.prisma.user.findUnique({
          where: { username: input.username },
          select: { id: true },
        });
        if (nameTaken) throw usernameTaken();
        // Otherwise the email clashed.
        this.mail.sendInBackground(signupAttemptMail(input.email));
        return;
      }
      throw error;
    }
    this.mail.sendInBackground(verifyEmailMail(input.email, token.token));
  }

  /**
   * Returns the user if the login and password match and the email is
   * confirmed. Unconfirmed users get a new confirmation link instead.
   */
  async login(input: LoginInput): Promise<AuthUser> {
    // Usernames can't contain "@", so this tells the two apart.
    const where = input.login.includes("@")
      ? { email: input.login }
      : { username: input.login };
    const user = await this.prisma.user.findUnique({
      where,
      select: {
        ...AUTH_USER_FIELDS,
        passwordHash: true,
        emailVerifiedAt: true,
      },
    });

    // Checks a password even when the user doesn't exist (see DUMMY_HASH).
    const passwordMatches = await verifyPassword(
      user?.passwordHash ?? (await DUMMY_HASH),
      input.password,
    );
    // The same message for both cases, so it doesn't reveal which was wrong.
    if (!user || !passwordMatches) {
      throw new UnauthorizedException({ message: WRONG_LOGIN });
    }

    // Only someone with the password gets this far, so it's safe to say the
    // account exists. A new link also covers lost or expired emails.
    if (!user.emailVerifiedAt) {
      const token = await this.emailTokens.create(user.id, "VERIFY_EMAIL");
      this.mail.sendInBackground(verifyEmailMail(user.email, token));
      throw new ForbiddenException({
        message:
          "Confirm your email first. We sent you a new link; check your inbox.",
      });
    }

    // Everything except the hash and the date.
    const { passwordHash, emailVerifiedAt, ...authUser } = user;
    return authUser;
  }

  /** Marks the email of the link's account as confirmed. */
  async verifyEmail(token: string): Promise<void> {
    const userId = await this.emailTokens.consume(token, "VERIFY_EMAIL");
    if (!userId) throw new BadRequestException({ message: BAD_LINK });
    await this.prisma.user.update({
      where: { id: userId },
      data: { emailVerifiedAt: new Date() },
    });
  }

  /**
   * Emails a password reset link if the email has an account. Returns at once
   * and does the work afterwards, so the response time doesn't reveal whether
   * the account exists.
   */
  forgotPassword(input: ForgotPasswordInput): void {
    void this.sendResetLink(input.email).catch((error: unknown) => {
      this.logger.error("Sending a password reset link failed", error);
    });
  }

  /**
   * Sets a new password from a reset link. Logs out every session, since the
   * old password may have been stolen. Also confirms the email: the link
   * proves the user can read it.
   */
  async resetPassword(input: ResetPasswordInput): Promise<AuthUser> {
    const userId = await this.emailTokens.consume(
      input.token,
      "RESET_PASSWORD",
    );
    if (!userId) throw new BadRequestException({ message: BAD_LINK });

    const { emailVerifiedAt } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { emailVerifiedAt: true },
    });
    const passwordHash = await hashPassword(input.password);
    // All or nothing: either every change happens, or none does.
    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        // An email confirmed earlier keeps its original date.
        data: { passwordHash, emailVerifiedAt: emailVerifiedAt ?? new Date() },
        select: AUTH_USER_FIELDS,
      }),
      this.prisma.session.deleteMany({ where: { userId } }),
      this.prisma.emailToken.deleteMany({ where: { userId } }),
    ]);
    return user;
  }

  private async sendResetLink(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (!user) return;
    const token = await this.emailTokens.create(user.id, "RESET_PASSWORD");
    this.mail.sendInBackground(resetPasswordMail(email, token));
  }

  /**
   * Deletes unconfirmed accounts past their time that hold this username or
   * email. Otherwise anyone could block a name, or someone else's email, by
   * signing up and never confirming.
   */
  private async deleteAbandonedAccounts(input: SignupInput): Promise<void> {
    await this.prisma.user.deleteMany({
      where: {
        OR: [{ username: input.username }, { email: input.email }],
        emailVerifiedAt: null,
        createdAt: {
          lt: new Date(Date.now() - UNCONFIRMED_ACCOUNT_LIFETIME_MS),
        },
      },
    });
  }
}
