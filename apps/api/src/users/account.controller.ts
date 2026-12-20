import {
  Body,
  Controller,
  Delete,
  Patch,
  Put,
  Req,
  UnsupportedMediaTypeException,
  UseGuards,
} from "@nestjs/common";
import {
  updateAccountSchema,
  type UpdateAccountInput,
} from "@tabber/shared/auth";
import { AVATAR_FORMATS_TEXT, type Account } from "@tabber/shared/users";
import type { Request } from "express";
import type { AuthUser } from "../auth/auth-user.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import { UsersService } from "./users.service.js";

/** Changes to the logged-in user's own profile. */
@Controller("account")
@UseGuards(AuthGuard)
export class AccountController {
  constructor(private readonly users: UsersService) {}

  @Patch()
  update(
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateAccountSchema }) body: UpdateAccountInput,
  ): Promise<Account> {
    return this.users.update(user.id, body);
  }

  /**
   * The body is the image itself, not JSON. app.setup.ts reads it as raw
   * bytes, but only for the accepted image types; for anything else, the
   * body isn't bytes and the request is refused here.
   */
  @Put("avatar")
  setAvatar(
    @CurrentUser() user: AuthUser,
    @Req() request: Request,
  ): Promise<Account> {
    const body: unknown = request.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      throw new UnsupportedMediaTypeException(
        `Send a ${AVATAR_FORMATS_TEXT} image.`,
      );
    }
    return this.users.setAvatar(user.id, body);
  }

  @Delete("avatar")
  removeAvatar(@CurrentUser() user: AuthUser): Promise<Account> {
    return this.users.removeAvatar(user.id);
  }
}
