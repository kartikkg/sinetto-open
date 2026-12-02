import { prisma } from "@/lib/db/client";

/**
 * IMDb ratings come from OMDb, not TMDB — TMDB only exposes the IMDb *id*, and
 * its own `vote_average` is TMDB users voting, which is a different number.
 *
 * OMDb's free tier allows 1,000 requests/day, so lookups are cached twice:
 * in the database for titles we have stored, and in Next's fetch cache for
 * everything else. That budget is also why ratings are fetched on detail pages
 * rather than for every card in a row.
 */
const OMDB_BASE = "https://www.omdbapi.com/";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const omdbConfigured = () => Boolean(process.env.OMDB_API_KEY);

export interface ImdbRating {
  rating: number;
  votes: number | null;
}

interface OmdbResponse {
  Response: "True" | "False";
  imdbRating?: string;
  imdbVotes?: string;
  Error?: string;
}

async function fetchFromOmdb(imdbId: string): Promise<ImdbRating | null> {
  const url = new URL(OMDB_BASE);
  url.searchParams.set("apikey", process.env.OMDB_API_KEY ?? "");
  url.searchParams.set("i", imdbId);

  // A rating is a nice extra: never worth holding a page for.
  const res = await fetch(url.toString(), { next: { revalidate: 86400 }, signal: AbortSignal.timeout(6_000) });
  if (!res.ok) return null;

  const data = (await res.json()) as OmdbResponse;
  if (data.Response !== "True" || !data.imdbRating || data.imdbRating === "N/A") return null;

  const rating = Number.parseFloat(data.imdbRating);
  if (!Number.isFinite(rating)) return null;

  const votes = data.imdbVotes ? Number.parseInt(data.imdbVotes.replace(/,/g, ""), 10) : NaN;
  return { rating, votes: Number.isFinite(votes) ? votes : null };
}

function isFresh(at: Date | null | undefined) {
  return Boolean(at && Date.now() - at.getTime() < CACHE_TTL_MS);
}

/** Identifies the local row to cache against, by its TMDB id. */
export interface RatingTarget {
  kind: "movie" | "tv";
  externalId: string;
}

const SELECT = { id: true, imdbRating: true, imdbVotes: true, imdbRatingAt: true } as const;

/**
 * IMDb rating for a title. Reads the stored value when it is under a week old,
 * otherwise fetches and writes it back. Rows are located by TMDB id rather than
 * IMDb id, because a row created before TMDB was configured has no IMDb id yet
 * — looking up by it would miss, and the cache would never populate.
 */
export async function lookupImdbRating(
  imdbId: string | null,
  target?: RatingTarget
): Promise<ImdbRating | null> {
  if (!imdbId || !omdbConfigured()) return null;

  const where = target
    ? { externalId: target.externalId, externalSource: "tmdb" }
    : { imdbId };

  const row =
    !target || target.kind === "movie"
      ? await prisma.movie.findFirst({ where, select: SELECT })
      : null;
  const showRow =
    row || (target && target.kind === "movie")
      ? null
      : await prisma.tVShow.findFirst({ where, select: SELECT });

  const cached = row ?? showRow;
  if (cached?.imdbRating != null && isFresh(cached.imdbRatingAt)) {
    return { rating: cached.imdbRating, votes: cached.imdbVotes };
  }

  try {
    const fresh = await fetchFromOmdb(imdbId);
    if (!fresh) return null;

    // Backfill imdbId too, so rows created before TMDB was wired up gain it.
    const data = {
      imdbId,
      imdbRating: fresh.rating,
      imdbVotes: fresh.votes,
      imdbRatingAt: new Date(),
    };
    if (row) await prisma.movie.update({ where: { id: row.id }, data });
    else if (showRow) await prisma.tVShow.update({ where: { id: showRow.id }, data });

    return fresh;
  } catch {
    // Serve a stale value rather than dropping the rating entirely.
    return cached?.imdbRating != null
      ? { rating: cached.imdbRating, votes: cached.imdbVotes }
      : null;
  }
}
