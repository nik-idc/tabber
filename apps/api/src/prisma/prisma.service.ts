import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

/**
 * The database client. Inject it anywhere to run queries, e.g.
 * `this.prisma.tab.findMany()`.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. See apps/api/.env.example.");
    }
    // Prisma talks to Postgres through `pg`, the usual Node driver.
    super({ adapter: new PrismaPg({ connectionString }) });
  }

  // Close the connections when the app stops.
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
