import { prisma } from "@/lib/db/client";
import { getEntertainmentProvider } from "@/lib/providers";
import type { MediaGenre } from "@/types";

type Kind = "movie" | "tv";

/**
 * Links a stored title to its TMDB genres. Every write is an upsert, so it's
 * safe to repeat and safe when two requests store the same title at once.
 * TMDB uses one id space for genres; a genre shared by films and series
 * (Drama is 18 in both) is one row.
 */
export async function storeGenres(kind: Kind, titleId: string, genres: MediaGenre[]) {
  if (genres.length === 0) return;
  await prisma.$transaction([
    ...genres.map((g) =>
      prisma.genre.upsert({
        where: { id: g.id },
        create: { id: g.id, name: g.name, mediaType: kind },
        update: {},
      })
    ),
    ...genres.map((g) =>
      kind === "movie"
        ? prisma.movieGenre.upsert({
            where: { movieId_genreId: { movieId: titleId, genreId: g.id } },
            create: { movieId: titleId, genreId: g.id },
            update: {},
          })
        : prisma.showGenre.upsert({
            where: { showId_genreId: { showId: titleId, genreId: g.id } },
            create: { showId: titleId, genreId: g.id },
            update: {},
          })
    ),
  ]);
}

/**
 * Titles stored before genres were recorded have none. Fetches and stores
 * them for up to `limit` titles, a few at a time; titles TMDB can't answer
 * for are skipped and tried again next time.
 */
export async function backfillGenres(
  titles: Array<{ kind: Kind; id: string; externalId: string }>,
  { limit = 60, concurrency = 6 } = {}
) {
  const queue = titles.slice(0, limit);
  const tmdb = getEntertainmentProvider();

  async function worker() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      try {
        const details = next.kind === "movie" ? await tmdb.getMovie(next.externalId) : await tmdb.getShow(next.externalId);
        await storeGenres(next.kind, next.id, details.genres ?? []);
      } catch {
        // Leave it for the next visit.
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
}
