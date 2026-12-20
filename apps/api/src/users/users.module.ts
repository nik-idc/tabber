import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { AccountController } from "./account.controller.js";
import { ProfilesController } from "./profiles.controller.js";
import { UsersService } from "./users.service.js";

@Module({
  // For AuthGuard.
  imports: [AuthModule],
  controllers: [ProfilesController, AccountController],
  providers: [UsersService],
})
export class UsersModule {}
