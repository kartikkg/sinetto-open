/**
 * Dates come in two kinds, and they need opposite handling:
 *
 * - Moments (a watch being logged, an account being created) happened at one
 *   instant and read differently around the world. They are shown and grouped
 *   (by day, month, year) in the viewer's time zone.
 * - Calendar dates from TMDB ("2024-02-27" release, air and birth dates) are
 *   the same date everywhere. They are never shifted: parsing one as midnight
 *   UTC and formatting it locally showed the previous day west of UTC.
 *
 * Server-rendered pages learn the viewer's zone from a cookie the browser sets
 * (see TimeZoneSync); until then they fall back to UTC.
 */

export const TZ_COOKIE = "tz";
export const DEFAULT_TIME_ZONE = "UTC";

const formatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** An IANA zone name the runtime supports, or the default. Cookie values are untrusted. */
export function safeTimeZone(value: string | null | undefined): string {
  if (!value || value.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) return DEFAULT_TIME_ZONE;
  try {
    partsFormatter(value);
    return value;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

interface WallClock {
  year: number;
  month: number; // 1–12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallClock(instant: Date | number, timeZone: string): WallClock {
  const values: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(instant)) {
    if (p.type !== "literal") values[p.type] = Number(p.value);
  }
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** The viewer's calendar date for a moment, as "YYYY-MM-DD". */
export function dayKey(instant: Date | number, timeZone: string): string {
  const w = wallClock(instant, timeZone);
  return `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`;
}

/** Today's date in a zone, as "YYYY-MM-DD". */
export function todayKey(timeZone: string, now: Date | number = Date.now()): string {
  return dayKey(now, timeZone);
}

/**
 * The latest date it is anywhere right now (UTC+14), as "YYYY-MM-DD". Pages
 * and responses cached for every viewer, which can't know the viewer's zone,
 * use it where "today" must not be in the past for anyone: a release on or
 * after it hasn't come out yet wherever the viewer is.
 */
export function latestTodayKey(now: Date | number = Date.now()): string {
  return todayKey("Pacific/Kiritimati", now);
}

export function yearIn(instant: Date | number, timeZone: string): number {
  return wallClock(instant, timeZone).year;
}

/** How far a zone is ahead of UTC at a given moment, in ms. */
function offsetAt(instant: number, timeZone: string): number {
  const w = wallClock(instant, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * The moment a calendar day starts in a zone. `month` is 0-based and may run
 * past 11 (Date.UTC rolls it into the next year), so (year + 1, 0, 1) and
 * (year, 12, 1) both mean New Year's Day.
 */
export function startOfDay(year: number, month: number, day: number, timeZone: string): Date {
  const guess = Date.UTC(year, month, day);
  const target = new Date(guess).toISOString().slice(0, 10);
  // Two passes settle the offset when it differs either side of the boundary (DST).
  const first = guess - offsetAt(guess, timeZone);
  const second = guess - offsetAt(first, timeZone);
  // Where clocks jump over midnight (DST starting at 00:00, as in Chile) one
  // candidate lands late the evening before; the day starts at the other.
  const onTheDay = [first, second].filter((t) => dayKey(t, timeZone) === target);
  return new Date(onTheDay.length > 0 ? Math.min(...onTheDay) : second);
}

/** [start, end) of a calendar year in a zone, for database range queries. */
export function yearRange(year: number, timeZone: string): { gte: Date; lt: Date } {
  return { gte: startOfDay(year, 0, 1, timeZone), lt: startOfDay(year + 1, 0, 1, timeZone) };
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for "YYYY-MM-DD" calendar dates, as TMDB sends them. */
export function isCalendarDate(value: string): boolean {
  return DATE_ONLY.test(value);
}

/** Whole days from one "YYYY-MM-DD" to another; negative when `to` is earlier. */
export function daysBetweenKeys(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** The "YYYY-MM-DD" a number of days after another (before, when negative). */
export function addDaysToKey(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
