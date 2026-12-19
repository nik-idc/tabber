import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { ScoreCheckerService } from "./score-checker.service.js";
import { TabsController } from "./tabs.controller.js";
import { TabsService } from "./tabs.service.js";

@Module({
  // For AuthGuard and OptionalAuthGuard.
  imports: [AuthModule],
  controllers: [TabsController],
  providers: [TabsService, ScoreCheckerService],
})
export class TabsModule {}
