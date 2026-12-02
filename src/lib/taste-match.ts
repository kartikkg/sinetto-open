import { prisma } from "@/lib/db/client";

export interface TasteMatch {
  /** 0–100, or null when there's too little in common to say. */
  score: number | null;
  /** What the score is based on. */
  basis: "ratings" | "overlap" | null;
  sharedRatings: number;
  films: Array<{ id: string; name: string; posterPath: string | null }>;
  filmCount: number;
  seriesCount: number;
  closest: Array<{ id: string; kind: "movie" | "tv"; name: string; mine: number; theirs: number }>;
  furthest: Array<{ id: string; kind: "movie" | "tv"; name: string; mine: number; theirs: number }>;
}

/** Ratings in common needed before the score is based on them rather than on what you've both watched. */
const MIN_SHARED_RATINGS = 3;

/**
 * How two people's taste lines up: what they've both watched and, where
 * they've both rated the same titles, how close their ratings are. The
 * caller checks that `otherId`'s activity is visible to the viewer.
 */
export async function tasteMatch(meId: string, otherId: string): Promise<TasteMatch> {
  const [myFilms, theirFilms, mySeries, theirSeries, myRatings, theirRatings] = await Promise.all([
    prisma.userMovie.findMany({ where: { userId: meId, status: "COMPLETED" }, select: { movieId: true } }),
    prisma.userMovie.findMany({
      where: { userId: otherId, status: "COMPLETED" },
      select: { movieId: true, movie: { select: { externalId: true, title: true, posterPath: true, popularity: true } } },
    }),
    prisma.episodeProgress.findMany({ where: { userId: meId, watched: true }, distinct: ["showId"], select: { showId: true } }),
    prisma.episodeProgress.findMany({ where: { userId: otherId, watched: true }, distinct: ["showId"], select: { showId: true } }),
    prisma.rating.findMany({ where: { userId: meId }, select: { movieId: true, showId: true, value: true } }),
    prisma.rating.findMany({
      where: { userId: otherId },
      select: { movieId: true, showId: true, value: true, movie: { select: { externalId: true, title: true } }, show: { select: { externalId: true, name: true } } },
    }),
  ]);

  const mine = new Set(myFilms.map((f) => f.movieId));
  const sharedFilms = theirFilms.filter((f) => mine.has(f.movieId));
  const mySeriesIds = new Set(mySeries.map((s) => s.showId));
  const sharedSeries = theirSeries.filter((s) => mySeriesIds.has(s.showId)).length;

  const myRatingOf = new Map(myRatings.map((r) => [r.movieId ? `m:${r.movieId}` : `s:${r.showId}`, r.value]));
  const pairs = theirRatings.flatMap((r) => {
    const key = r.movieId ? `m:${r.movieId}` : `s:${r.showId}`;
    const my = myRatingOf.get(key);
    if (my === undefined) return [];
    const title = r.movie ? { id: r.movie.externalId, kind: "movie" as const, name: r.movie.title } : r.show ? { id: r.show.externalId, kind: "tv" as const, name: r.show.name } : null;
    return title ? [{ ...title, mine: my, theirs: r.value }] : [];
  });

  let score: number | null = null;
  let basis: TasteMatch["basis"] = null;
  if (pairs.length >= MIN_SHARED_RATINGS) {
    // Ratings run 1–10, so 9 is the furthest apart two can be.
    const meanGap = pairs.reduce((n, p) => n + Math.abs(p.mine - p.theirs), 0) / pairs.length;
    score = Math.round(100 * (1 - meanGap / 9));
    basis = "ratings";
  } else {
    // Without enough ratings, how much of what they watch overlaps.
    const union = new Set([...mine, ...theirFilms.map((f) => f.movieId)]).size + new Set([...mySeriesIds, ...theirSeries.map((s) => s.showId)]).size;
    const shared = sharedFilms.length + sharedSeries;
    if (union > 0 && shared > 0) {
      // Jaccard overlap is tiny for big libraries; the square root spreads it into a readable range.
      score = Math.min(99, Math.round(100 * Math.sqrt(shared / union)));
      basis = "overlap";
    }
  }

  const byGap = [...pairs].sort((a, b) => Math.abs(a.mine - a.theirs) - Math.abs(b.mine - b.theirs));
  return {
    score,
    basis,
    sharedRatings: pairs.length,
    films: sharedFilms
      .sort((a, b) => (b.movie.popularity ?? 0) - (a.movie.popularity ?? 0))
      .slice(0, 12)
      .map((f) => ({ id: f.movie.externalId, name: f.movie.title, posterPath: f.movie.posterPath })),
    filmCount: sharedFilms.length,
    seriesCount: sharedSeries,
    closest: byGap.slice(0, 3),
    furthest: byGap.length > 3 ? byGap.slice(-3).reverse().filter((p) => Math.abs(p.mine - p.theirs) >= 3) : [],
  };
}
