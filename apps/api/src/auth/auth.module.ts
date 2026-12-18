import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
import { SessionsService } from "./sessions.service.js";

@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionsService, AuthGuard],
  // Other modules can protect their routes with AuthGuard.
  exports: [SessionsService, AuthGuard],
})
export class AuthModule {}
