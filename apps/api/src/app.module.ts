import { Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module.js";
import { HealthModule } from "./health/health.module.js";
import { MailModule } from "./mail/mail.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { TabsModule } from "./tabs/tabs.module.js";

/** The root module. Each feature has its own module, listed here. */
@Module({
  imports: [
    PrismaModule,
    MailModule,
    // Rate limits, used by routes marked `@UseGuards(ThrottlerGuard)`.
    // `forRootAsync` reads the settings when the app starts, so tests can
    // change them per app.
    ThrottlerModule.forRootAsync({
      useFactory: () => ({
        throttlers: [
          {
            ttl: 60_000,
            // Attempts per minute, per IP address and route.
            limit: Number(process.env.AUTH_RATE_LIMIT ?? 10),
          },
        ],
        errorMessage: "Too many attempts. Try again in a minute.",
      }),
    }),
    HealthModule,
    AuthModule,
    TabsModule,
  ],
})
export class AppModule {}
