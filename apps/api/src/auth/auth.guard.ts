import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "./auth-user.js";
import {
  clearSessionCookie,
  SESSION_COOKIE,
  setSessionCookie,
} from "./session-cookie.js";
import { SessionsService } from "./sessions.service.js";

/**
 * Lets a request through only with a valid session cookie, like a route guard
 * in Angular. Add it with `@UseGuards(AuthGuard)`, then get the user with
 * `@CurrentUser()`.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    // `cookies` comes from cookie-parser (set up in app.setup.ts).
    const token: unknown = request.cookies[SESSION_COOKIE];
    if (typeof token !== "string") throw new UnauthorizedException();

    const session = await this.sessions.validate(token);
    if (!session) {
      // Expired or logged out elsewhere: the browser can drop the cookie.
      clearSessionCookie(response);
      throw new UnauthorizedException();
    }
    if (session.renewed) setSessionCookie(response, token, session.expiresAt);

    (request as AuthenticatedRequest).user = session.user;
    return true;
  }
}
