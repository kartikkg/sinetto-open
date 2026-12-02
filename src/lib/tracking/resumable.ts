import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { getEntertainmentProvider } from "@/lib/providers";
import { SET_ASIDE } from "@/lib/tracking/set-aside";

/** A show to pick up: the next episode after the furthest one watched. */
export interface Resume {
  externalId: string;
  name: string;
  posterPath: string | null;
  backdropPath: string | null;
  season: number;
  episode: number;
  episodeName: string | null;
  percent: number;
}

interface NextEpisode {
  seasonNumber: number;
  episodeNumber: number;
  name: string | null;
  airDate: Date | string | null;
}

interface Position {
  /** The earliest season the user has watched anything of. */
  startSeason: number;
  /** Episodes watched, not counting specials (TMDB totals leave them out). */
  watched: number;
  /** Their first unwatched stored episode from that season on, if any. */
  next: NextEpisode | null;
}

/** Shows are checked in batches of this many times the row size. */
const BATCH_FACTOR = 2;

/**
 * Shows the user has started but not finished, most recently watched first,
 * each with the first episode they haven't marked, counting from the first
 * season they watched any of (someone who tracks from season 3 isn't sent
 * back to season 1). Specials (season 0) are skipped, a show whose next
 * episode hasn't aired yet counts as caught up rather than resumable, and
 * shows put on hold or stopped are left out.
 *
 * Episodes are stored a season at a time, when someone first opens or marks
 * that season. So when the stored episodes run out, the next one may be the
 * start of a season nobody has loaded yet (finish season 1, and season 2
 * isn't stored); that one comes from TMDB.
 */
export async function getResumable(userId: string, limit: number): Promise<Resume[]> {
  const [progress, setAside] = await Promise.all([
    prisma.episodeProgress.groupBy({
      by: ["showId"],
      where: { userId, watched: true },
      _max: { watchedAt: true },
      orderBy: { _max: { watchedAt: "desc" } },
    }),
    prisma.userShow.findMany({ where: { userId, status: { in: SET_ASIDE } }, select: { showId: true } }),
  ]);
  const skip = new Set(setAside.map((s) => s.showId));
  const started = progress.filter((s) => !skip.has(s.showId));

  const now = Date.now();
  const resumable: Resume[] = [];

  // Finished shows don't fill a slot, so keep checking further back until
  // the row is full or there's nothing left.
  let cursor = 0;
  while (cursor < started.length && resumable.length < limit) {
    const batch = started.slice(cursor, cursor + limit * BATCH_FACTOR);
    const ids = batch.map((s) => s.showId);
    const [positions, shows, seasons] = await Promise.all([
      watchPositions(userId, ids),
      prisma.tVShow.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          externalId: true,
          name: true,
          posterPath: true,
          backdropPath: true,
          numberOfSeasons: true,
          numberOfEpisodes: true,
        },
      }),
      prisma.season.findMany({ where: { showId: { in: ids }, seasonNumber: { gt: 0 } }, select: { showId: true, seasonNumber: true } }),
    ]);
    const showById = new Map(shows.map((s) => [s.id, s]));
    const storedSeasons = new Map<string, Set<number>>();
    for (const s of seasons) {
      if (!storedSeasons.has(s.showId)) storedSeasons.set(s.showId, new Set());
      storedSeasons.get(s.showId)!.add(s.seasonNumber);
    }

    const toResume = (show: (typeof shows)[number], watched: number, next: NextEpisode | null): Resume | null => {
      if (!next) return null; // through everything
      if (next.airDate && new Date(next.airDate).getTime() > now) return null; // caught up
      const total = show.numberOfEpisodes ?? 0;
      return {
        externalId: show.externalId,
        name: show.name,
        posterPath: show.posterPath,
        backdropPath: show.backdropPath,
        season: next.seasonNumber,
        episode: next.episodeNumber,
        episodeName: next.name,
        percent: total > 0 ? Math.min(100, Math.round((watched / total) * 100)) : 0,
      };
    };

    // In order, and only as far as the row could still fill: a TMDB lookup
    // counts as a probable entry, so shows further back aren't looked up
    // unless one comes back empty.
    const entries: Array<Resume | null | Promise<Resume | null>> = [];
    let probable = resumable.length;
    for (const { showId } of batch) {
      if (probable >= limit) break;
      cursor++;
      const show = showById.get(showId);
      const position = positions.get(showId);
      if (!show || !position) continue;
      const { startSeason, next, watched } = position;
      const unloaded = firstUnloadedSeason(storedSeasons.get(showId), startSeason, show.numberOfSeasons);
      const entry =
        unloaded !== null && (!next || unloaded < next.seasonNumber)
          ? seasonPremiere(show.externalId, unloaded).then((premiere) => toResume(show, watched, premiere))
          : toResume(show, watched, next);
      entries.push(entry);
      if (entry) probable++;
    }

    for (const entry of await Promise.all(entries)) {
      if (entry && resumable.length < limit) resumable.push(entry);
    }
  }

  return resumable;
}

/** The lowest season from `from` on that TMDB lists for a show but isn't stored yet, if any. */
function firstUnloadedSeason(stored: Set<number> | undefined, from: number, seasonCount: number | null): number | null {
  for (let n = from; n <= (seasonCount ?? 0); n++) {
    if (!stored?.has(n)) return n;
  }
  return null;
}

/** A season's first episode, from TMDB (cached). Null if TMDB has no episodes for it or can't be reached. */
async function seasonPremiere(showExternalId: string, seasonNumber: number): Promise<NextEpisode | null> {
  try {
    const season = await getEntertainmentProvider().getSeason(showExternalId, seasonNumber);
    const first = [...(season.episodes ?? [])].sort((a, b) => a.episodeNumber - b.episodeNumber)[0];
    if (!first) return null;
    return { seasonNumber, episodeNumber: first.episodeNumber, name: first.name || null, airDate: first.airDate };
  } catch {
    return null;
  }
}

/**
 * For each show: the earliest season (outside specials) the user has watched
 * any of, and their first unwatched stored episode from there on. One query.
 */
async function watchPositions(userId: string, showIds: string[]): Promise<Map<string, Position>> {
  const rows = await prisma.$queryRaw<
    Array<{ showId: string; startSeason: number | bigint; watched: number | bigint } & { [K in keyof NextEpisode]: NextEpisode[K] | null }>
  >`
    WITH "start" AS (
      SELECT p."showId", MIN(w."seasonNumber") AS "season", COUNT(*) AS "watched"
      FROM "EpisodeProgress" p
      JOIN "Episode" w ON w."id" = p."episodeId"
      WHERE p."userId" = ${userId} AND p."watched" = true AND w."seasonNumber" > 0
        AND p."showId" IN (${Prisma.join(showIds)})
      GROUP BY p."showId"
    ),
    "ranked" AS (
      SELECT e."showId", e."seasonNumber", e."episodeNumber", e."name", e."airDate",
        ROW_NUMBER() OVER (PARTITION BY e."showId" ORDER BY e."seasonNumber", e."episodeNumber") AS "rank"
      FROM "Episode" e
      JOIN "start" s ON s."showId" = e."showId"
      -- Repeating the id list lets SQLite use the showId index; joining on
      -- "start" alone made it scan every stored episode.
      WHERE e."showId" IN (${Prisma.join(showIds)})
        AND e."seasonNumber" >= s."season"
        AND NOT EXISTS (
          SELECT 1 FROM "EpisodeProgress" p
          WHERE p."userId" = ${userId} AND p."episodeId" = e."id" AND p."watched" = true
        )
    )
    SELECT s."showId", s."season" AS "startSeason", s."watched", r."seasonNumber", r."episodeNumber", r."name", r."airDate"
    FROM "start" s
    LEFT JOIN "ranked" r ON r."showId" = s."showId" AND r."rank" = 1`;

  return new Map(
    rows.map((r) => [
      r.showId,
      {
        startSeason: Number(r.startSeason),
        watched: Number(r.watched),
        next:
          r.seasonNumber === null || r.episodeNumber === null
            ? null
            : { seasonNumber: Number(r.seasonNumber), episodeNumber: Number(r.episodeNumber), name: r.name, airDate: r.airDate },
      },
    ])
  );
}
