import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL: "http://localhost:4174",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // The API on an empty test database. See apps/api/scripts/e2e-server.ts.
      command: "pnpm --filter api e2e:server",
      url: "http://localhost:3174/api/health",
      // Links in emails point to the web app below.
      env: { PORT: "3174", APP_URL: "http://localhost:4174" },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      // Builds the app and serves it, so tests run against the production
      // build. /api goes to the API above.
      command: "pnpm build && pnpm preview --port 4174 --strictPort",
      url: "http://localhost:4174",
      env: { API_URL: "http://localhost:3174" },
      reuseExistingServer: false,
    },
  ],
});
