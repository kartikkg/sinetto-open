import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { getEntertainmentProvider } from "@/lib/providers";
import { daysBetweenKeys, isCalendarDate, todayKey } from "@/lib/time-zone";
import { getViewerTimeZone } from "@/lib/viewer-time-zone";

export interface UpcomingEntry {
  showExternalId: string;
  showName: string;
  posterPath: string | null;
  stillPath: string | null;
  seasonNumber: number;
  episodeNumber: number;
  episodeName: string;
  airDate: string;
  /** Whole days from today; 0 means it airs today. */
  daysAway: number;
  /** True when this episode opens a season the user hasn't started. */
  isSeasonPremiere: boolean;
  /** How the show got onto the user's radar. */
  source: "watching" | "watchlist";
}

/** Shows the user tracks, either by episode progress or by saving them, minus ones they've stopped watching. */
async function trackedShows(userId: string) {
  const [progressed, listed, stopped] = await Promise.all([
    prisma.episodeProgress.findMany({
      where: { userId, watched: true },
      distinct: ["showId"],
      select: { show: { select: { externalId: true, name: true, posterPath: true } } },
    }),
    prisma.watchlistItem.findMany({
      where: { userId, showId: { not: null } },
      select: { show: { select: { externalId: true, name: true, posterPath: true } } },
    }),
    prisma.userShow.findMany({
      where: { userId, status: "DROPPED" },
      select: { show: { select: { externalId: true } } },
    }),
  ]);
  const skip = new Set(stopped.map((s) => s.show.externalId));

  const map = new Map<
    string,
    { externalId: string; name: string; posterPath: string | null; source: "watching" | "watchlist" }
  >();

  // Watching wins over watchlist when a show is both.
  for (const row of listed) {
    if (row.show && !skip.has(row.show.externalId)) {
      map.set(row.show.externalId, { ...row.show, source: "watchlist" });
    }
  }
  for (const row of progressed) {
    if (row.show && !skip.has(row.show.externalId)) {
      map.set(row.show.externalId, { ...row.show, source: "watching" });
    }
  }

  return [...map.values()];
}

/**
 * The signed-in user's upcoming episodes, soonest first.
 *
 * TMDB reports the next scheduled episode per show, so this is one detail call
 * per tracked show — cached for an hour by the provider's fetch layer.
 * Returns [] for signed-out users, or when TMDB is unavailable.
 */
export async function getUpcomingForUser(limit = 30): Promise<UpcomingEntry[]> {
  const session = await auth();
  if (!session?.user?.id) return [];
  // Air dates are calendar dates; "days away" counts from the viewer's today.
  return getUpcomingFor(session.user.id, todayKey(await getViewerTimeZone()), limit);
}

/**
 * Upcoming episodes for any user, counted from `today` ("YYYY-MM-DD"). For
 * callers without a session, like the calendar feed a calendar app fetches.
 */
export async function getUpcomingFor(userId: string, today: string, limit = 30): Promise<UpcomingEntry[]> {
  const tmdbConfigured = Boolean(process.env.TMDB_ACCESS_TOKEN || process.env.TMDB_API_KEY);
  if (!tmdbConfigured) return [];

  try {
    const shows = await trackedShows(userId);
    if (shows.length === 0) return [];

    const provider = getEntertainmentProvider();

    const entries = await Promise.all(
      shows.map(async (show): Promise<UpcomingEntry | null> => {
        try {
          const detail = await provider.getShow(show.externalId);
          const next = detail.nextEpisodeToAir;
          if (!next?.airDate) return null;

          if (!isCalendarDate(next.airDate)) return null;
          const daysAway = daysBetweenKeys(today, next.airDate);
          if (daysAway < 0) return null; // already aired

          return {
            showExternalId: show.externalId,
            showName: detail.name || show.name,
            posterPath: detail.posterPath ?? show.posterPath,
            stillPath: next.stillPath,
            seasonNumber: next.seasonNumber,
            episodeNumber: next.episodeNumber,
            episodeName: next.name,
            airDate: next.airDate,
            daysAway,
            isSeasonPremiere: next.episodeNumber === 1,
            source: show.source,
          };
        } catch {
          return null;
        }
      })
    );

    return entries
      .filter((e): e is UpcomingEntry => e !== null)
      .sort((a, b) => a.airDate.localeCompare(b.airDate))
      .slice(0, limit);
  } catch {
    return [];
  }
}
