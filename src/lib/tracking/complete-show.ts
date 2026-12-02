import type { Episode, TVShow } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { HttpError } from "@/lib/api/http";
import { ensureSeason } from "@/lib/db/ensure-content";
import { setEpisodesWatched } from "@/lib/db/episode-progress";
import * as activity from "@/lib/social/activity";

/**
 * "Completed" means the whole show was watched, so it counts in statistics,
 * history and progress like ticking every episode would: each aired episode
 * the user hasn't marked yet is marked watched at `at`. Specials (season 0)
 * and episodes that haven't aired are left alone, and episodes already marked
 * keep their own dates.
 *
 * `at` is also stored as the show's completedAt, which is how
 * {@link undoCompletion} later finds exactly these episodes again.
 */
export async function completeShow(userId: string, show: TVShow, at: Date): Promise<Episode[]> {
  const seasonNumbers = Array.from({ length: show.numberOfSeasons ?? 0 }, (_, i) => i + 1);
  const seasons = await Promise.all(
    seasonNumbers.map((n) =>
      ensureSeason(show, n).catch((err) => {
        // TMDB's season count can include one that isn't published yet.
        if (err instanceof HttpError && err.status === 404) return null;
        throw err;
      })
    )
  );

  const aired = (date: Date | null) => !!date && date <= at;
  const watched = new Set(
    (await prisma.episodeProgress.findMany({ where: { userId, showId: show.id, watched: true }, select: { episodeId: true } })).map(
      (p) => p.episodeId
    )
  );
  const toMark = seasons.flatMap((season) =>
    season
      ? // An episode with no date of its own counts as aired once its season has.
        season.episodes.filter((e) => !watched.has(e.id) && (e.airDate ? aired(e.airDate) : aired(season.airDate)))
      : []
  );

  await setEpisodesWatched(userId, show.id, toMark, true, () => at);
  await activity.episodesWatched(userId, show.id, toMark, true);
  return toMark;
}

/**
 * Taking "Completed" off a show (or undoing it) unmarks the episodes that
 * completing it marked: those watched at exactly its completedAt. Episodes
 * the user ticked themselves, before or since, stay watched.
 */
export async function undoCompletion(userId: string, showId: string, completedAt: Date): Promise<void> {
  const rows = await prisma.episodeProgress.findMany({
    where: { userId, showId, watched: true, watchedAt: completedAt },
    select: { episode: true },
  });
  const episodes = rows.map((r) => r.episode);
  await setEpisodesWatched(userId, showId, episodes, false);
  await activity.episodesWatched(userId, showId, episodes, false);
}
