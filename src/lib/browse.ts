import { getEntertainmentProvider } from "@/lib/providers";

/** The Movies and TV Shows grids: TMDB's popular titles, or one genre's. */
export type BrowseKind = "movie" | "tv";

/** TMDB serves at most this many pages of any listing. */
export const MAX_PAGE = 500;

export interface BrowseItem {
  id: number;
  title: string;
  posterPath: string | null;
  date?: string;
  rating: number;
}

export interface BrowseBatch {
  items: BrowseItem[];
  /** How many pages the listing has, capped at MAX_PAGE. */
  totalPages: number;
}

export async function loadBrowsePage(kind: BrowseKind, genreId: number | undefined, page: number): Promise<BrowseBatch> {
  const tmdb = getEntertainmentProvider();
  if (kind === "movie") {
    const res = await (genreId ? tmdb.getMoviesByGenre(genreId, page) : tmdb.getPopularMovies(page));
    return {
      totalPages: Math.min(res.totalPages, MAX_PAGE),
      items: res.results.map((m): BrowseItem => ({ id: m.id, title: m.title, posterPath: m.posterPath, date: m.releaseDate, rating: m.voteAverage })),
    };
  }
  const res = await (genreId ? tmdb.getShowsByGenre(genreId, page) : tmdb.getPopularShows(page));
  return {
    totalPages: Math.min(res.totalPages, MAX_PAGE),
    items: res.results.map((s): BrowseItem => ({ id: s.id, title: s.name, posterPath: s.posterPath, date: s.firstAirDate, rating: s.voteAverage })),
  };
}
