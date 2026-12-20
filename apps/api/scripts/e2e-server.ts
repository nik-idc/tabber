// Starts the built API on an empty `tabber_e2e` database, for the web app's
// end-to-end tests (apps/web/playwright.config.ts). Run with `pnpm e2e:server`.
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import {
  emptyDatabase,
  migrateDatabase,
  testDatabaseUrl,
} from "./test-database.ts";

const databaseUrl = testDatabaseUrl("tabber_e2e");
migrateDatabase(databaseUrl);
emptyDatabase(databaseUrl);
// The tests read the emails from this folder (apps/web/e2e/mail.ts).
const mailDir = ".mail-e2e";
rmSync(mailDir, { recursive: true, force: true });
// Uploaded files, like profile pictures.
const storageDir = ".storage-e2e";
rmSync(storageDir, { recursive: true, force: true });

const server = spawn(process.execPath, ["dist/main.js"], {
  env: {
    ...process.env,
    DATABASE_URL: databaseUrl,
    // The tests sign up and log in many times from one address.
    AUTH_RATE_LIMIT: "1000",
    MAIL_TRANSPORT: "file",
    MAIL_DIR: mailDir,
    STORAGE_DIR: storageDir,
  },
  stdio: "inherit",
});
// Stop the API when Playwright stops this script.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.kill(signal));
}
server.on("exit", (code) => process.exit(code ?? 0));
