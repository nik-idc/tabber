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
import type { Request, Response } from "express";
import type { AuthUser } from "./auth-user.js";
import { AuthGuard } from "./auth.guard.js";
import {
  loginSchema,
  signupSchema,
  type LoginInput,
  type SignupInput,
} from "./auth.schemas.js";
import { AuthService } from "./auth.service.js";
import { CurrentUser } from "./current-user.decorator.js";
import {
  clearSessionCookie,
  SESSION_COOKIE,
  setSessionCookie,
} from "./session-cookie.js";
import { SessionsService } from "./sessions.service.js";

/**
 * Sign-up, login, and logout.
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
  ) {}

  // `passthrough: true` lets the method set cookies on the response and still
  // return the body the usual way.
  @Post("signup")
  // Limits attempts per IP address (settings in app.module.ts).
  @UseGuards(ThrottlerGuard)
  async signup(
    @Body({ schema: signupSchema }) body: SignupInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUser> {
    const user = await this.auth.signup(body);
    await this.startSession(user.id, response);
    return user;
  }

  @Post("login")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUser> {
    const user = await this.auth.login(body);
    await this.startSession(user.id, response);
    return user;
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

  @Get("me")
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  private async startSession(userId: string, response: Response) {
    const { token, expiresAt } = await this.sessions.create(userId);
    setSessionCookie(response, token, expiresAt);
  }
}
