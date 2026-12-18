import { migrateDatabase, testDatabaseUrl } from "../scripts/test-database.ts";

/** Runs once before all tests: brings the test database up to date. */
export default function setup() {
  migrateDatabase(testDatabaseUrl("tabber_test"));
}
