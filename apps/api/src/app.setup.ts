import {
  BadRequestException,
  StandardSchemaValidationPipe,
  type LoggerService,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { MAX_SCORE_BYTES } from "@tabber/shared/tabs";
import cookieParser from "cookie-parser";
import { json } from "express";
import { AppModule } from "./app.module.js";

/**
 * Creates the app with its app-wide settings. Shared by main.ts and the
 * tests, so both run the same app.
 */
export async function createApp(options?: {
  logger?: LoggerService | false;
}): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    ...options,
    // Nest would also read form-encoded bodies, which forms on other sites
    // can send. Only JSON is turned on below.
    bodyParser: false,
  });
  // Tab routes carry whole scores, so they get a larger limit, checked after
  // unzipping: the web app zips scores (`Content-Encoding: gzip`), and a small
  // zipped body could otherwise unpack into something huge. Registered first,
  // so these requests are already read when the general parser below sees
  // them, and it skips them.
  app.use("/api/tabs", json({ limit: MAX_SCORE_BYTES }));
  // Everything else: Express's default limit of 100 KB.
  app.useBodyParser("json");
  // Every route starts with /api, so the web app and the API can share a domain.
  app.setGlobalPrefix("api");
  // Reads the Cookie header into `request.cookies`.
  app.use(cookieParser());
  // Checks route parameters that have a schema, like
  // `@Body({ schema: signupSchema })`. A failed check answers 400 with one
  // message per field: `{ message, errors: { username: "..." } }`.
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) => {
        const errors: Record<string, string> = {};
        for (const issue of issues) {
          const first = issue.path?.[0];
          const field = String(
            typeof first === "object" ? first.key : (first ?? ""),
          );
          // Keep the first problem with each field.
          errors[field] ??= issue.message;
        }
        return new BadRequestException({
          message: "Some fields need fixing.",
          errors,
        });
      },
    }),
  );
  return app;
}
