import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AUTH_USER_FIELDS, type AuthUser } from "./auth-user.js";
import type { LoginInput, SignupInput } from "./auth.schemas.js";
import { hashPassword, verifyPassword } from "./password.js";

const WRONG_LOGIN = "Wrong username, email, or password.";

/**
 * A hash of a password nobody has, made once at startup. Logins for unknown
 * users check against it, so they take as long as logins for real users.
 * Otherwise the response time would reveal which usernames exist.
 */
const DUMMY_HASH = hashPassword("not a real password");

/** Signing up and checking logins. Sessions are in `SessionsService`. */
@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async signup(input: SignupInput): Promise<AuthUser> {
    const taken = await this.prisma.user.findFirst({
      where: { OR: [{ username: input.username }, { email: input.email }] },
      select: { username: true },
    });
    if (taken) {
      throw taken.username === input.username
        ? new ConflictException({
            message: "This username is taken.",
            errors: { username: "This username is taken." },
          })
        : new ConflictException({
            message: "This email already has an account.",
            errors: { email: "This email already has an account." },
          });
    }

    try {
      return await this.prisma.user.create({
        data: {
          username: input.username,
          email: input.email,
          passwordHash: await hashPassword(input.password),
        },
        select: AUTH_USER_FIELDS,
      });
    } catch (error) {
      // P2002: a unique column clashed. Happens when two sign-ups with the
      // same name arrive at the same moment, after both passed the check.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException({
          message: "This username or email is taken.",
        });
      }
      throw error;
    }
  }

  /** Returns the user if the login and password match. */
  async login(input: LoginInput): Promise<AuthUser> {
    // Usernames can't contain "@", so this tells the two apart.
    const where = input.login.includes("@")
      ? { email: input.login }
      : { username: input.login };
    const user = await this.prisma.user.findUnique({
      where,
      select: { ...AUTH_USER_FIELDS, passwordHash: true },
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

    // Everything except the hash.
    const { passwordHash, ...authUser } = user;
    return authUser;
  }
}
