import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthGuard, OptionalAuthGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
import { EmailTokensService } from "./email-tokens.service.js";
import { SessionsService } from "./sessions.service.js";

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionsService,
    EmailTokensService,
    AuthGuard,
    OptionalAuthGuard,
  ],
  // Other modules can protect their routes with these guards.
  exports: [SessionsService, AuthGuard, OptionalAuthGuard],
})
export class AuthModule {}
