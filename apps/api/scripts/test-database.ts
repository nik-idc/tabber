// Helpers for the throwaway databases that tests use. Run by Vitest and by
// scripts/e2e-server.ts, never by the app itself.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

/**
 * The URL of a database named `name` on the same server, with the same user,
 * as DATABASE_URL (from the environment or apps/api/.env).
 */
export function testDatabaseUrl(name: "tabber_test" | "tabber_e2e"): string {
  if (!process.env.DATABASE_URL && existsSync(".env")) process.loadEnvFile();
  const mainUrl = process.env.DATABASE_URL;
  if (!mainUrl) {
    throw new Error("DATABASE_URL is not set. See apps/api/.env.example.");
  }
  const url = new URL(mainUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

/**
 * Throws unless the URL points to a test database. Called before anything
 * that deletes data, so a mistake can never empty the real one.
 */
export function assertTestDatabase(url: string) {
  const name = new URL(url).pathname.slice(1);
  if (!/_(test|e2e)$/.test(name)) {
    throw new Error(
      `Refusing to delete data in "${name}": not a test database.`,
    );
  }
}

function prisma(args: string[], url: string, input?: string) {
  execFileSync("pnpm", ["exec", "prisma", ...args], {
    env: { ...process.env, DATABASE_URL: url },
    input,
    stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"],
  });
}

/**
 * Applies the migrations the database doesn't have yet. Creates the database
 * first if it doesn't exist, which needs the CREATEDB permission. Deletes
 * nothing.
 */
export function migrateDatabase(url: string) {
  prisma(["migrate", "deploy"], url);
}

/** Empties every table. Only works on test databases. */
export function emptyDatabase(url: string) {
  assertTestDatabase(url);
  // CASCADE also empties the tables that point to users.
  prisma(["db", "execute", "--stdin"], url, "TRUNCATE users CASCADE;");
}
