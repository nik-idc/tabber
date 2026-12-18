import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

/** Tells whether the API and its database work, for hosting and monitoring tools. */
@Controller("health")
export class HealthController {
  // Writes to the server's output, labeled "HealthController".
  private readonly logger = new Logger(HealthController.name);

  // Nest creates PrismaService and passes it in (dependency injection).
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    try {
      // The smallest possible query: it only proves the database answers.
      await this.prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      // The reason goes to the server log only, never to the response.
      this.logger.error("Database check failed", error);
      // 503 Service Unavailable.
      throw new ServiceUnavailableException({
        status: "error",
        database: "down",
      });
    }
    // Nest sends returned objects as JSON.
    return { status: "ok", database: "up" };
  }
}
