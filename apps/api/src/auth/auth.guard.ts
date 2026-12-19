import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import type { Request, Response } from "express";
import type { AuthenticatedRequest, AuthUser } from "./auth-user.js";
import {
  clearSessionCookie,
  SESSION_COOKIE,
  setSessionCookie,
} from "./session-cookie.js";
import { SessionsService } from "./sessions.service.js";

/**
 * The user whose session cookie came with the request, or null. Also keeps
 * the cookie up to date: renews it, or drops it if the session is gone.
 */
async function sessionUser(
  context: ExecutionContext,
  sessions: SessionsService,
): Promise<AuthUser | null> {
  const http = context.switchToHttp();
  const request = http.getRequest<Request>();
  const response = http.getResponse<Response>();

  // `cookies` comes from cookie-parser (set up in app.setup.ts).
  const token: unknown = request.cookies[SESSION_COOKIE];
  if (typeof token !== "string") return null;

  const session = await sessions.validate(token);
  if (!session) {
    // Expired or logged out elsewhere: the browser can drop the cookie.
    clearSessionCookie(response);
    return null;
  }
  if (session.renewed) setSessionCookie(response, token, session.expiresAt);
  return session.user;
}

/**
 * Lets a request through only with a valid session cookie, like a route guard
 * in Angular. Add it with `@UseGuards(AuthGuard)`, then get the user with
 * `@CurrentUser()`.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = await sessionUser(context, this.sessions);
    if (!user) throw new UnauthorizedException();
    context.switchToHttp().getRequest<AuthenticatedRequest>().user = user;
    return true;
  }
}

/**
 * Lets every request through, and notes who's logged in, if anyone. For
 * routes that anyone may use but that answer differently for the logged-in
 * user. Get the user with `@OptionalUser()`.
 */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = await sessionUser(context, this.sessions);
    if (user) {
      context.switchToHttp().getRequest<AuthenticatedRequest>().user = user;
    }
    return true;
  }
}
