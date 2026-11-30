import { DateTime, IANAZone } from "luxon";

export const COMMON_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
] as const;

export function isValidTimeZone(tz: string): boolean {
  return IANAZone.isValidZone(tz);
}

/**
 * Parses a "YYYY-MM-DD" date and "HH:mm" time in the given IANA timezone
 * and returns a UTC JavaScript Date.
 */
export function zonedDateTimeToUtc(
  dateStr: string,
  timeStr: string,
  timeZone: string
): Date {
  const dt = DateTime.fromFormat(`${dateStr} ${timeStr}`, "yyyy-MM-dd HH:mm", {
    zone: timeZone,
  });
  if (!dt.isValid) {
    throw new Error(
      `Invalid zoned date/time "${dateStr} ${timeStr}" for zone "${timeZone}": ${dt.invalidReason}`
    );
  }
  return dt.toUTC().toJSDate();
}

/**
 * Formats a UTC Date as "YYYY-MM-DD" in the given IANA timezone.
 */
export function formatDateInZone(date: Date, timeZone: string): string {
  return DateTime.fromJSDate(date, { zone: "utc" })
    .setZone(timeZone)
    .toFormat("yyyy-MM-dd");
}

/**
 * Formats a UTC Date as "HH:mm" in the given IANA timezone.
 */
export function formatTimeInZone(date: Date, timeZone: string): string {
  return DateTime.fromJSDate(date, { zone: "utc" })
    .setZone(timeZone)
    .toFormat("HH:mm");
}

/**
 * Converts "HH:mm" to minutes since midnight (0 - 1439).
 */
export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Converts minutes since midnight to "HH:mm".
 */
export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
