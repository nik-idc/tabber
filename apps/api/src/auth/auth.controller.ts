import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { Account } from "@tabber/shared/users";
import type { Request, Response } from "express";
import { FileStorage } from "../storage/file-storage.js";
import { toAccount, type AuthUser } from "./auth-user.js";
import { AuthGuard } from "./auth.guard.js";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  verifyEmailSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type ResetPasswordInput,
  type SignupInput,
  type VerifyEmailInput,
} from "@tabber/shared/auth";
import { AuthService } from "./auth.service.js";
import { CurrentUser } from "./current-user.decorator.js";
import {
  clearSessionCookie,
  SESSION_COOKIE,
  setSessionCookie,
} from "./session-cookie.js";
import { SessionsService } from "./sessions.service.js";

/**
 * Sign-up, login, logout, and the pages behind the email links.
 *
 * CSRF: the session cookie is `SameSite=Lax`, so browsers don't send it with
 * POSTs that other sites start. On top of that, bodies are only read as JSON,
 * which a form on another site can't send.
 */
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly files: FileStorage,
  ) {}

  /** Doesn't log in: that happens after the email is confirmed. */
  @Post("signup")
  // 202 Accepted: the request is fine, and the rest happens by email.
  @HttpCode(202)
  // Limits attempts per IP address (settings in app.module.ts).
  @UseGuards(ThrottlerGuard)
  async signup(@Body({ schema: signupSchema }) body: SignupInput) {
    await this.auth.signup(body);
  }

  // `passthrough: true` lets the method set cookies on the response and still
  // return the body the usual way.
  @Post("login")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Account> {
    const user = await this.auth.login(body);
    await this.startSession(user.id, response);
    return toAccount(user, this.files);
  }

  /** Always succeeds, even without a session. */
  @Post("logout")
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token: unknown = request.cookies[SESSION_COOKIE];
    if (typeof token === "string") await this.sessions.delete(token);
    clearSessionCookie(response);
  }

  @Post("verify-email")
  @HttpCode(204)
  async verifyEmail(
    @Body({ schema: verifyEmailSchema }) body: VerifyEmailInput,
  ) {
    await this.auth.verifyEmail(body.token);
  }

  /** Always answers the same, whether or not the email has an account. */
  @Post("forgot-password")
  @HttpCode(202)
  @UseGuards(ThrottlerGuard)
  forgotPassword(
    @Body({ schema: forgotPasswordSchema }) body: ForgotPasswordInput,
  ) {
    this.auth.forgotPassword(body);
  }

  /** Sets the new password and logs in. */
  @Post("reset-password")
  @HttpCode(200)
  async resetPassword(
    @Body({ schema: resetPasswordSchema }) body: ResetPasswordInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Account> {
    const user = await this.auth.resetPassword(body);
    await this.startSession(user.id, response);
    return toAccount(user, this.files);
  }

  @Get("me")
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthUser): Account {
    return toAccount(user, this.files);
  }

  private async startSession(userId: string, response: Response) {
    const { token, expiresAt } = await this.sessions.create(userId);
    setSessionCookie(response, token, expiresAt);
  }
}
