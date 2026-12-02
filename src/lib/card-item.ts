/**
 * The shape every card, row and hero renders. Built from live provider results
 * so the UI never depends on the provider's own response shapes.
 */
export interface CardItem {
  id: number;
  title: string;
  year: string;
  rating: number;
  mediaType: "movie" | "tv";
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  genres?: string[];
  seasons?: number;
  status?: string;
  /** A short label drawn on the card, such as "Stopped". */
  badge?: string;
}

/** Maps a provider search/list/detail result onto {@link CardItem}. */
export function toCardItem(r: {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  releaseDate?: string;
  firstAirDate?: string;
  voteAverage?: number;
  numberOfSeasons?: number;
  status?: string;
  genres?: Array<{ name: string }> | string[];
  mediaType: "movie" | "tv";
}): CardItem {
  const date = r.releaseDate ?? r.firstAirDate ?? "";
  const genres = Array.isArray(r.genres)
    ? r.genres.map((g) => (typeof g === "string" ? g : g.name))
    : undefined;

  return {
    id: r.id,
    title: r.title ?? r.name ?? "Untitled",
    year: date ? date.slice(0, 4) : "",
    rating: r.voteAverage ?? 0,
    mediaType: r.mediaType,
    overview: r.overview ?? "",
    posterPath: r.posterPath ?? null,
    backdropPath: r.backdropPath ?? null,
    genres,
    seasons: r.numberOfSeasons,
    status: r.status,
  };
}

/** Maps a stored Movie row onto {@link CardItem}. */
export function movieRowToCard(m: {
  externalId: string;
  title: string;
  overview: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: Date | null;
  voteAverage: number | null;
}): CardItem {
  return {
    id: Number(m.externalId),
    title: m.title,
    year: m.releaseDate ? String(m.releaseDate.getUTCFullYear()) : "",
    rating: m.voteAverage ?? 0,
    mediaType: "movie",
    overview: m.overview ?? "",
    posterPath: m.posterPath,
    backdropPath: m.backdropPath,
  };
}

/** Maps a stored TVShow row onto {@link CardItem}. */
export function showRowToCard(s: {
  externalId: string;
  name: string;
  overview: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  firstAirDate: Date | null;
  voteAverage: number | null;
  numberOfSeasons: number | null;
  status: string | null;
}): CardItem {
  return {
    id: Number(s.externalId),
    title: s.name,
    year: s.firstAirDate ? String(s.firstAirDate.getUTCFullYear()) : "",
    rating: s.voteAverage ?? 0,
    mediaType: "tv",
    overview: s.overview ?? "",
    posterPath: s.posterPath,
    backdropPath: s.backdropPath,
    seasons: s.numberOfSeasons ?? undefined,
    status: s.status ?? undefined,
  };
}

/** The fields a card draws. */
export type CardSummary = Pick<
  CardItem,
  "id" | "title" | "year" | "rating" | "mediaType" | "posterPath" | "backdropPath" | "seasons" | "badge"
>;

/**
 * Trims an item to what a card draws. Rows and cards are client components,
 * so every field handed to them is written into the page or API response —
 * overviews alone were over a third of the home page's data. Unset fields are
 * left out rather than sent as undefined, which React also serialises.
 */
export function toCardSummary(item: CardSummary): CardSummary {
  const summary: CardSummary = {
    id: item.id,
    title: item.title,
    year: item.year,
    rating: item.rating,
    mediaType: item.mediaType,
    posterPath: item.posterPath,
    backdropPath: item.backdropPath,
  };
  if (item.seasons !== undefined) summary.seasons = item.seasons;
  if (item.badge !== undefined) summary.badge = item.badge;
  return summary;
}

/** Seasons for a show, release year for a film. */
export function lengthLabel(item: Pick<CardItem, "seasons" | "year">): string {
  if (item.seasons) return `${item.seasons} Season${item.seasons > 1 ? "s" : ""}`;
  return item.year;
}
