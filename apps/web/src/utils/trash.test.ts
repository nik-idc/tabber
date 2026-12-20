import { expect, test } from "vitest";
import { deletionText } from "./trash";

/** A local date and time, as the user's clock shows it. */
function at(day: number, hour = 12) {
  return new Date(2026, 0, day, hour);
}

test("counts the days until the 30 days are up", () => {
  const deletedAt = at(1).toISOString();
  expect(deletionText(deletedAt, at(1))).toBe(
    "Will be deleted forever in 30 days",
  );
  expect(deletionText(deletedAt, at(29))).toBe(
    "Will be deleted forever in 2 days",
  );
  expect(deletionText(deletedAt, at(30))).toBe(
    "Will be deleted forever in 1 day",
  );
});

test("counts calendar days, not 24-hour periods", () => {
  // Deleted at 23:00; at 01:00 the next day, it's one day closer.
  const deletedAt = at(1, 23).toISOString();
  expect(deletionText(deletedAt, at(2, 1))).toBe(
    "Will be deleted forever in 29 days",
  );
});

test("on the last day, says today, then soon", () => {
  const deletedAt = at(1, 12).toISOString();
  expect(deletionText(deletedAt, at(31, 9))).toBe(
    "Will be deleted forever later today",
  );
  expect(deletionText(deletedAt, at(31, 13))).toBe(
    "Will be deleted forever soon",
  );
});
