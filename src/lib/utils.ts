import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { daysBetweenKeys, DEFAULT_TIME_ZONE, isCalendarDate } from "@/lib/time-zone";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * "February 27, 2024". A "YYYY-MM-DD" calendar date (TMDB release, air and
 * birth dates) prints as that date wherever the viewer is. A moment (an ISO
 * timestamp) prints as the date it was in `timeZone` — pass the viewer's.
 */
export function formatDate(dateString: string | null | undefined, timeZone = DEFAULT_TIME_ZONE): string {
  if (!dateString) return "Unknown";
  const calendar = isCalendarDate(dateString);
  const date = new Date(calendar ? `${dateString}T00:00:00Z` : dateString);
  if (isNaN(date.getTime())) return "Unknown";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: calendar ? "UTC" : timeZone,
  });
}

export function formatYear(dateString: string | null | undefined): string {
  if (!dateString) return "";
  if (isCalendarDate(dateString)) return dateString.slice(0, 4);
  const date = new Date(dateString);
  return isNaN(date.getTime()) ? "" : String(date.getUTCFullYear());
}

export function formatRuntime(minutes: number | null | undefined): string {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatRating(rating: number | null | undefined): string {
  if (rating == null) return "N/A";
  return rating.toFixed(1);
}

export function formatWatchTime(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  const w = Math.floor(d / 7);
  if (w < 52) return `${w}w`;
  const y = Math.floor(d / 365);
  return `${y}y`;
}

/**
 * Whole days from `today` (the viewer's date, "YYYY-MM-DD" — see todayKey) to
 * a calendar date: 0 is today, negative is past. Null for missing or
 * malformed dates.
 */
export function daysUntil(dateString: string | null | undefined, today: string): number | null {
  if (!dateString) return null;
  const day = dateString.slice(0, 10);
  if (!isCalendarDate(day)) return null;
  return daysBetweenKeys(today, day);
}

export function formatCountdown(dateString: string | null | undefined, today: string): string {
  const days = daysUntil(dateString, today);
  if (days === null) return "";
  if (days < 0) return "Aired";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength).trimEnd() + "…";
}
