import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module.js";

/** The root module. Each feature has its own module, listed here. */
@Module({
  imports: [HealthModule],
})
export class AppModule {}
