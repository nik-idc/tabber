import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL: "http://localhost:4174",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Builds the app and serves it, so tests run against the production build.
  webServer: {
    command: "pnpm build && pnpm preview --port 4174 --strictPort",
    url: "http://localhost:4174",
    reuseExistingServer: false,
  },
});
