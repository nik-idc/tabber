// When tabs in the trash are deleted forever, and how to say so.
import { TRASH_DAYS } from "@tabber/shared/tabs";

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a tab moved to the trash at `deletedAt` (ISO) is deleted forever. */
export function deletedForeverAt(deletedAt: string): Date {
  return new Date(Date.parse(deletedAt) + TRASH_DAYS * DAY_MS);
}

/** Midnight at the start of a date's day, in the user's time zone. */
function startOfDay(date: Date): number {
  return new Date(date).setHours(0, 0, 0, 0);
}

/**
 * Says when a tab in the trash is deleted forever, counted in calendar days:
 * "Will be deleted forever in 3 days". A tab deleted yesterday evening ends
 * its 30 days the same way, on the evening of the 30th day.
 */
export function deletionText(deletedAt: string, now = new Date()): string {
  const end = deletedForeverAt(deletedAt);
  // Math.round: a day with a clock change is 23 or 25 hours long.
  const days = Math.round((startOfDay(end) - startOfDay(now)) / DAY_MS);
  if (days > 1) return `Will be deleted forever in ${days} days`;
  if (days === 1) return "Will be deleted forever in 1 day";
  // The server deletes old tabs once an hour, so a tab can stay a little
  // past its time.
  return end > now
    ? "Will be deleted forever later today"
    : "Will be deleted forever soon";
}
