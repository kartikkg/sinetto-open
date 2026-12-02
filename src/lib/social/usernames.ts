import { z } from "zod";

/** Names that would collide with pages, or impersonate the service. */
const RESERVED = new Set([
  "admin", "administrator", "api", "auth", "check", "search", "sinetto", "cinetrack", "community", "feed", "help", "join", "lists",
  "me", "mod", "moderator", "null", "official", "privacy", "root", "settings", "staff", "support",
  "system", "terms", "undefined", "user", "users", "you",
]);

export const USERNAME_HINT = "3–30 characters: letters, numbers, underscores and full stops.";

/**
 * A community handle, stored lower-case so @Film_Fan and @film_fan are the
 * same person. Full stops can't start, end or repeat.
 */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(30, "Use at most 30 characters")
  .regex(/^[a-z0-9_](?:[a-z0-9_.]*[a-z0-9_])?$/, USERNAME_HINT)
  .refine((u) => !u.includes(".."), "Full stops can't be next to each other")
  .refine((u) => !RESERVED.has(u), "That username isn't available");

export const bioSchema = z.string().trim().max(300, "Keep your bio to 300 characters");

/** `/u/[username]` for someone with a handle. */
export function profilePath(username: string) {
  return `/u/${encodeURIComponent(username)}`;
}
