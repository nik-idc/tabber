import { defineConfig } from "vitest/config";
import { testDatabaseUrl } from "./scripts/test-database.ts";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts", "src/**/*.test.ts"],
    // Creates and empties the test database once before all tests.
    globalSetup: "./test/global-setup.ts",
    env: {
      // The tests' own database, so they never touch your real data.
      DATABASE_URL: testDatabaseUrl("tabber_test"),
      // High enough that only the rate limit test hits it.
      AUTH_RATE_LIMIT: "1000",
      // Emails stay in a list that tests read (see test/helpers.ts).
      MAIL_TRANSPORT: "memory",
      // Uploaded files go here; emptied before each test (test/helpers.ts).
      STORAGE_DIR: ".storage-test",
    },
    // Test files share one database, so they run one at a time.
    fileParallelism: false,
  },
});
