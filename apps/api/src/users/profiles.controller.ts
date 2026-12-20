import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { usernameSchema } from "@tabber/shared/auth";
import type { Profile, UsernameAvailability } from "@tabber/shared/users";
import { UsersService } from "./users.service.js";

/**
 * What anyone can see, logged in or not. `@Controller()` without a path:
 * the routes below start at the root, so they can use two different paths.
 */
@Controller()
export class ProfilesController {
  constructor(private readonly users: UsersService) {}

  @Get("users/:username")
  profile(@Param("username") username: string): Promise<Profile> {
    return this.users.profile(username);
  }

  /**
   * For the sign-up form, which asks while the user types. Names that break
   * the rules count as not available. The limit is higher than for the
   * other auth routes, since one sign-up can ask several times.
   */
  @Get("usernames/:username/availability")
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async availability(
    @Param("username") username: string,
  ): Promise<UsernameAvailability> {
    const parsed = usernameSchema.safeParse(username);
    return {
      available:
        parsed.success && (await this.users.isUsernameFree(parsed.data)),
    };
  }
}
