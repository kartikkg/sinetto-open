import { prisma } from "@/lib/db/client";
import { getEntertainmentProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/errors";
import { HttpError, isUniqueViolation, notFound } from "@/lib/api/http";
import { storeGenres } from "@/lib/db/title-genres";
import { storeCreditsQuietly } from "@/lib/credits";
import type { Movie, TVShow, Episode, Prisma } from "@prisma/client";
import type { MediaGenre } from "@/types";

/**
 * Title, season and episode rows are shared by every user, so they are created
 * once, from TMDB, and never invented. Three rules keep that true:
 *
 * 1. The id TMDB returns must equal the id requested. TMDB reads the leading
 *    digits of "1.5" and answers with title #1; storing the raw string created
 *    duplicate records.
 * 2. Creation tolerates losing a race. Two first-time requests for the same
 *    title both see "missing" and both insert; the loser's unique-constraint
 *    error is treated as "already created" and the row is re-read.
 * 3. An episode TMDB doesn't list doesn't exist. There is no placeholder
 *    fallback — that let any request add fake episodes for everyone.
 */

type SeasonWithEpisodes = Prisma.SeasonGetPayload<{ include: { episodes: true } }>;

async function fromProvider<T>(fn: () => Promise<T>, what: string): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ProviderError && err.status === 404) throw notFound(`${what} not found`);
    throw err;
  }
}

async function createOnce<T>(create: () => Promise<T>, reread: () => Promise<T | null>): Promise<T> {
  try {
    return await create();
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const row = await reread();
    if (!row) throw err;
    return row;
  }
}

export async function ensureMovie(externalId: string): Promise<Movie> {
  const where = { externalId, externalSource: "tmdb" };
  const existing = await prisma.movie.findFirst({ where });
  if (existing) return existing;

  const data = await fromProvider(() => getEntertainmentProvider().getMovie(externalId), "Movie");
  if (String(data.id) !== externalId) throw notFound("Movie not found");

  const movie = await createOnce(
    () =>
      prisma.movie.create({
        data: {
          externalId,
          externalSource: "tmdb",
          title: data.title,
          originalTitle: data.originalTitle,
          overview: data.overview,
          posterPath: data.posterPath,
          backdropPath: data.backdropPath,
          releaseDate: data.releaseDate ? new Date(data.releaseDate) : null,
          runtime: data.runtime,
          status: data.status,
          voteAverage: data.voteAverage,
          voteCount: data.voteCount,
          popularity: data.popularity,
          adult: data.adult,
          originalLanguage: data.originalLanguage,
          imdbId: data.imdbId,
        },
      }),
    () => prisma.movie.findFirst({ where })
  );
  await storeGenresQuietly("movie", movie.id, data.genres);
  await storeCreditsQuietly("movie", movie.id, { cast: data.cast ?? [], makers: data.crew ?? [] });
  return movie;
}

/** Genres feed statistics only; failing to store them must not fail the tracking action. */
async function storeGenresQuietly(kind: "movie" | "tv", id: string, genres: MediaGenre[] | undefined) {
  try {
    await storeGenres(kind, id, genres ?? []);
  } catch (err) {
    console.error(`Storing genres for ${kind} ${id} failed`, err);
  }
}

export async function ensureShow(externalId: string): Promise<TVShow> {
  const where = { externalId, externalSource: "tmdb" };
  const existing = await prisma.tVShow.findFirst({ where });
  if (existing) return existing;

  const data = await fromProvider(() => getEntertainmentProvider().getShow(externalId), "Show");
  if (String(data.id) !== externalId) throw notFound("Show not found");

  const show = await createOnce(
    () =>
      prisma.tVShow.create({
        data: {
          externalId,
          externalSource: "tmdb",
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
          originalLanguage: data.originalLanguage,
          imdbId: data.imdbId,
          networks: JSON.stringify(data.networks ?? []),
        },
      }),
    () => prisma.tVShow.findFirst({ where })
  );
  await storeGenresQuietly("tv", show.id, data.genres);
  await storeCreditsQuietly("tv", show.id, { cast: data.cast ?? [], makers: data.creators ?? [] });
  return show;
}

function loadSeason(showId: string, seasonNumber: number) {
  return prisma.season.findUnique({
    where: { showId_seasonNumber: { showId, seasonNumber } },
    include: { episodes: true },
  });
}

function episodeData(showId: string, seasonNumber: number, e: {
  episodeNumber: number;
  name: string;
  overview: string;
  stillPath: string | null;
  airDate: string | null;
  runtime: number | null;
  voteAverage: number;
}) {
  return {
    showId,
    seasonNumber,
    episodeNumber: e.episodeNumber,
    name: e.name,
    overview: e.overview,
    stillPath: e.stillPath,
    airDate: e.airDate ? new Date(e.airDate) : null,
    runtime: e.runtime,
    voteAverage: e.voteAverage,
  };
}

/** A season and all of its episodes, created in one atomic write the first time. */
export async function ensureSeason(show: TVShow, seasonNumber: number): Promise<SeasonWithEpisodes> {
  const existing = await loadSeason(show.id, seasonNumber);
  if (existing) return existing;

  const data = await fromProvider(
    () => getEntertainmentProvider().getSeason(show.externalId, seasonNumber),
    "Season"
  );

  try {
    // A nested create is a single transaction: the season never exists without its episodes.
    await prisma.season.create({
      data: {
        showId: show.id,
        seasonNumber,
        name: data.name,
        overview: data.overview,
        posterPath: data.posterPath,
        airDate: data.airDate ? new Date(data.airDate) : null,
        episodeCount: data.episodes?.length ?? null,
        episodes: { create: (data.episodes ?? []).map((e) => episodeData(show.id, seasonNumber, e)) },
      },
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
  }

  const season = await loadSeason(show.id, seasonNumber);
  if (!season) throw new Error(`Season ${seasonNumber} of show ${show.externalId} could not be stored`);
  return season;
}

/** {@link refreshSeason} for a stored season looked up by number; does nothing if it isn't stored. */
export async function refreshStoredSeason(show: TVShow, seasonNumber: number): Promise<void> {
  const season = await loadSeason(show.id, seasonNumber);
  if (season) await refreshSeason(show, season);
}

/**
 * Pulls episodes TMDB has added since the season was stored (a show still
 * airing), without touching ones already present.
 */
async function refreshSeason(show: TVShow, season: SeasonWithEpisodes): Promise<Episode[]> {
  const data = await fromProvider(
    () => getEntertainmentProvider().getSeason(show.externalId, season.seasonNumber),
    "Season"
  );
  const have = new Set(season.episodes.map((e) => e.episodeNumber));

  for (const e of data.episodes ?? []) {
    if (have.has(e.episodeNumber)) continue;
    try {
      await prisma.episode.create({
        data: { seasonId: season.id, ...episodeData(show.id, season.seasonNumber, e) },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }

  if ((data.episodes?.length ?? 0) !== season.episodeCount) {
    await prisma.season.update({
      where: { id: season.id },
      data: { episodeCount: data.episodes?.length ?? null },
    });
  }

  return prisma.episode.findMany({ where: { seasonId: season.id } });
}

export async function ensureEpisode(
  showExternalId: string,
  seasonNumber: number,
  episodeNumber: number
): Promise<Episode> {
  const { episodes } = await resolveEpisodes(showExternalId, [{ season: seasonNumber, episode: episodeNumber }]);
  return episodes[0];
}

/**
 * Resolves a set of episodes to stored rows, all or nothing: if any requested
 * episode doesn't exist on TMDB, nothing is returned and a 404 lists the
 * offenders, so callers can validate before writing a single row.
 */
export async function resolveEpisodes(
  showExternalId: string,
  wanted: Array<{ season: number; episode: number }>
): Promise<{ show: TVShow; episodes: Episode[] }> {
  const show = await ensureShow(showExternalId);

  const bySeason = new Map<number, Set<number>>();
  for (const w of wanted) {
    if (!bySeason.has(w.season)) bySeason.set(w.season, new Set());
    bySeason.get(w.season)!.add(w.episode);
  }

  const episodes: Episode[] = [];
  const missing: Array<{ season: number; episode: number }> = [];

  for (const [seasonNumber, numbers] of bySeason) {
    let season: SeasonWithEpisodes;
    try {
      season = await ensureSeason(show, seasonNumber);
    } catch (err) {
      if (err instanceof HttpError && err.status === 404) {
        for (const episode of numbers) missing.push({ season: seasonNumber, episode });
        continue;
      }
      throw err;
    }

    let stored = new Map(season.episodes.map((e) => [e.episodeNumber, e]));
    if ([...numbers].some((n) => !stored.has(n))) {
      stored = new Map((await refreshSeason(show, season)).map((e) => [e.episodeNumber, e]));
    }

    for (const n of numbers) {
      const row = stored.get(n);
      if (row) episodes.push(row);
      else missing.push({ season: seasonNumber, episode: n });
    }
  }

  if (missing.length > 0) {
    throw notFound(
      missing.length === 1
        ? `S${missing[0].season}E${missing[0].episode} does not exist`
        : `${missing.length} requested episodes do not exist`,
      { missing: missing.slice(0, 25) }
    );
  }

  return { show, episodes };
}
