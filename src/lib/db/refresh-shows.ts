import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { refreshStoredSeason } from "@/lib/db/ensure-content";
import { getEntertainmentProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/errors";

const HOUR = 60 * 60 * 1000;

/** How long stored show details count as current. Finished shows rarely change. */
const FRESH_FOR = { airing: 12 * HOUR, finished: 7 * 24 * HOUR };
const FINISHED = ["Ended", "Canceled"];

/** Shows refreshed per call, so one visit never turns into dozens of TMDB requests. */
const PER_CALL = 8;

/** Shows being refreshed right now, so overlapping requests don't repeat the work. */
const inFlight = new Set<string>();

/**
 * Brings stored shows up to date with TMDB: episode and season totals, air
 * dates, status and artwork, plus any episodes added to stored seasons.
 *
 * Show rows are created once, from TMDB, the first time anyone tracks the
 * show. Without this their totals froze at that moment, so when a season
 * gained episodes, people who had watched everything aired were shown the
 * show as finished and weren't offered the new ones.
 *
 * Only shows past their freshness window are refreshed, oldest first. Meant to
 * run after a response is sent (`after()`); failures are logged, never thrown.
 */
export async function refreshStaleShows(showIds: string[]): Promise<void> {
  if (showIds.length === 0) return;
  const now = Date.now();

  const stale = await prisma.tVShow.findMany({
    where: {
      id: { in: showIds.filter((id) => !inFlight.has(id)) },
      OR: [
        { lastSyncedAt: { lt: new Date(now - FRESH_FOR.finished) } },
        { lastSyncedAt: { lt: new Date(now - FRESH_FOR.airing) }, status: { notIn: FINISHED } },
        { lastSyncedAt: { lt: new Date(now - FRESH_FOR.airing) }, status: null },
      ],
    },
    orderBy: { lastSyncedAt: "asc" },
    take: PER_CALL,
    include: { seasons: { select: { seasonNumber: true, episodeCount: true } } },
  });

  for (const show of stale) inFlight.add(show.id);
  try {
    for (const show of stale) {
      try {
        await refreshShow(show);
      } catch (err) {
        console.error(`Refreshing show ${show.externalId} failed`, err);
      }
    }
  } finally {
    for (const show of stale) inFlight.delete(show.id);
  }
}

type StoredShow = Prisma.TVShowGetPayload<{ include: { seasons: { select: { seasonNumber: true; episodeCount: true } } } }>;

async function refreshShow(show: StoredShow) {
  let data;
  try {
    data = await getEntertainmentProvider().getShow(show.externalId);
  } catch (err) {
    // Gone from TMDB: keep what's stored, and stop asking until the next window.
    if (err instanceof ProviderError && err.status === 404) {
      await prisma.tVShow.update({ where: { id: show.id }, data: { lastSyncedAt: new Date() } });
      return;
    }
    throw err;
  }
  if (String(data.id) !== show.externalId) return;

  const updated = await prisma.tVShow.update({
    where: { id: show.id },
    data: {
      name: data.name,
      originalName: data.originalName,
      overview: data.overview,
      posterPath: data.posterPath,
      backdropPath: data.backdropPath,
      firstAirDate: data.firstAirDate ? new Date(data.firstAirDate) : null,
      lastAirDate: data.lastAirDate ? new Date(data.lastAirDate) : null,
      status: data.status,
      voteAverage: data.voteAverage,
      voteCount: data.voteCount,
      popularity: data.popularity,
      numberOfSeasons: data.numberOfSeasons,
      numberOfEpisodes: data.numberOfEpisodes,
      networks: JSON.stringify(data.networks ?? []),
      lastSyncedAt: new Date(),
    },
  });

  // Stored seasons TMDB now lists more episodes for.
  const listed = new Map((data.seasons ?? []).map((s) => [s.seasonNumber, s.episodeCount]));
  for (const season of show.seasons) {
    const count = listed.get(season.seasonNumber);
    if (count !== undefined && count > (season.episodeCount ?? 0)) {
      await refreshStoredSeason(updated, season.seasonNumber);
    }
  }
}
