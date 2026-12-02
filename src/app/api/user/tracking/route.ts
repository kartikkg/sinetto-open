import { after, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { refreshStaleShows } from "@/lib/db/refresh-shows";

/**
 * One-shot read of everything the tracking store needs, so the client hydrates
 * with a single request instead of one per title.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const [watchlist, watchedMovies, progress] = await Promise.all([
    prisma.watchlistItem.findMany({
      where: { userId },
      select: { movie: { select: { externalId: true } }, show: { select: { externalId: true } } },
    }),
    prisma.userMovie.findMany({
      where: { userId, status: "COMPLETED" },
      select: { movie: { select: { externalId: true } } },
    }),
    prisma.episodeProgress.findMany({
      where: { userId, watched: true },
      select: {
        episode: { select: { seasonNumber: true, episodeNumber: true } },
        show: { select: { externalId: true } },
      },
    }),
  ]);

  const episodes: Record<string, string[]> = {};
  for (const row of progress) {
    if (!row.show) continue;
    const key = `tv:${row.show.externalId}`;
    (episodes[key] ??= []).push(`${row.episode.seasonNumber}:${row.episode.episodeNumber}`);
  }

  // Episode totals come from the stored show record, so progress percentages
  // reflect the real season/episode counts rather than anything derived.
  const trackedIds = Object.keys(episodes).map((k) => k.slice(3));
  const shows = trackedIds.length
    ? await prisma.tVShow.findMany({
        where: { externalId: { in: trackedIds }, externalSource: "tmdb" },
        select: { id: true, externalId: true, numberOfEpisodes: true },
      })
    : [];

  const totals: Record<string, number> = {};
  for (const s of shows) {
    if (s.numberOfEpisodes) totals[`tv:${s.externalId}`] = s.numberOfEpisodes;
  }

  // Every signed-in page load asks for this, so it's where the user's shows
  // are kept current: new episodes and seasons show up on the next load.
  after(() => refreshStaleShows(shows.map((s) => s.id)));

  return NextResponse.json({
    watchlist: watchlist
      .map((w) =>
        w.movie ? `movie:${w.movie.externalId}` : w.show ? `tv:${w.show.externalId}` : null
      )
      .filter((k): k is string => k !== null),
    watchedMovies: watchedMovies.map((m) => `movie:${m.movie.externalId}`),
    episodes,
    totals,
  });
}
