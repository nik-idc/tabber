import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";

/** The root module. Each feature has its own module, listed here. */
@Module({
  imports: [PrismaModule, HealthModule],
})
export class AppModule {}
