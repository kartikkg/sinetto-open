import type { WatchStatus } from "@/types";

/**
 * Statuses for a title the user has set aside, keeping everything they've
 * watched of it:
 *
 * - PAUSED ("On hold"): out of Watching and Continue Watching, listed under
 *   My List → On hold. Shows and films.
 * - DROPPED ("Stopped"): a show they won't finish. Out of Watching, Continue
 *   Watching, upcoming episodes and recommendation seeds; listed under
 *   Watched, since they did watch part of it.
 *
 * Marking a new episode watched puts a show back to WATCHING.
 */
export const SET_ASIDE: WatchStatus[] = ["PAUSED", "DROPPED"];
