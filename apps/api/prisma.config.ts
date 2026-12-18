// Settings for the Prisma CLI (migrations, code generation).
// Docs: https://www.prisma.io/docs/orm/reference/prisma-config-reference
import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Load apps/api/.env, if it exists. CI has no .env and doesn't need one.
if (existsSync(".env")) process.loadEnvFile();

// Stop the CLI from sending anonymous usage data to Prisma. Set here rather
// than in .env, so it also applies in CI.
process.env.CHECKPOINT_DISABLE = "1";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
