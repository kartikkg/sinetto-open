// ============================================================
// PROVIDER-AGNOSTIC TYPES
// These are what the app uses internally — not TMDB-specific
// ============================================================

export interface MediaGenre {
  id: number;
  name: string;
}

export interface CastMember {
  id: number;
  name: string;
  character?: string;
  profilePath?: string | null;
  order?: number;
}

export interface CrewMember {
  id: number;
  name: string;
  job: string;
  department: string;
  profilePath?: string | null;
}

export interface Video {
  key: string;
  site: string;
  type: string;
  name: string;
  official: boolean;
}

export interface MovieResult {
  id: number;
  title: string;
  originalTitle: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  runtime: number | null;
  genres: MediaGenre[];
  voteAverage: number;
  voteCount: number;
  popularity: number;
  adult: boolean;
  status: string;
  tagline: string;
  budget: number;
  revenue: number;
  originalLanguage: string;
  imdbId: string | null;
  cast: CastMember[];
  crew: CrewMember[];
  videos: Video[];
  similar: MovieListItem[];
  recommendations: MovieListItem[];
  externalSource: string;
}

export interface MovieListItem {
  id: number;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  voteAverage: number;
  popularity: number;
  overview: string;
  genreIds: number[];
  externalSource: string;
}

export interface TVShowResult {
  id: number;
  name: string;
  originalName: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  firstAirDate: string;
  lastAirDate: string;
  status: string;
  type: string;
  genres: MediaGenre[];
  voteAverage: number;
  voteCount: number;
  popularity: number;
  numberOfSeasons: number;
  numberOfEpisodes: number;
  imdbId: string | null;
  nextEpisodeToAir: UpcomingEpisode | null;
  lastEpisodeToAir: UpcomingEpisode | null;
  networks: Array<{ id: number; name: string; logoPath: string | null }>;
  originalLanguage: string;
  creators: CrewMember[];
  cast: CastMember[];
  videos: Video[];
  seasons: SeasonSummary[];
  similar: TVShowListItem[];
  recommendations: TVShowListItem[];
  externalSource: string;
}

export interface TVShowListItem {
  id: number;
  name: string;
  posterPath: string | null;
  backdropPath: string | null;
  firstAirDate: string;
  voteAverage: number;
  popularity: number;
  overview: string;
  genreIds: number[];
  externalSource: string;
}

export interface SeasonSummary {
  id: number;
  seasonNumber: number;
  name: string;
  overview: string;
  posterPath: string | null;
  airDate: string;
  episodeCount: number;
}

export interface SeasonDetail extends SeasonSummary {
  episodes: EpisodeDetail[];
}

export interface EpisodeDetail {
  id: number;
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  stillPath: string | null;
  airDate: string;
  runtime: number | null;
  voteAverage: number;
  voteCount: number;
}

export interface PersonResult {
  id: number;
  name: string;
  biography: string;
  profilePath: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  popularity: number;
  knownForDepartment: string;
  movieCredits: Array<MovieListItem & { character?: string; job?: string }>;
  tvCredits: Array<TVShowListItem & { character?: string; job?: string }>;
  externalSource: string;
}

export interface SearchResults {
  movies: MovieListItem[];
  shows: TVShowListItem[];
  people: Array<{
    id: number;
    name: string;
    profilePath: string | null;
    knownForDepartment: string;
    popularity: number;
  }>;
  totalResults: number;
  page: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  results: T[];
  page: number;
  totalPages: number;
  totalResults: number;
}

// ============================================================
// USER-FACING TYPES
// ============================================================

export type WatchStatus = "WATCHLIST" | "WATCHING" | "COMPLETED" | "DROPPED" | "PAUSED";

export interface UserMovieData {
  status: WatchStatus;
  watchedAt?: Date;
  rating?: number;
  review?: string;
  isFavorite?: boolean;
  inWatchlist?: boolean;
}

export interface UserShowData {
  status: WatchStatus;
  currentSeasonNumber?: number;
  currentEpisodeNumber?: number;
  episodesWatched?: number;
  totalEpisodes?: number;
  progressPercent?: number;
  rating?: number;
  review?: string;
  isFavorite?: boolean;
  inWatchlist?: boolean;
}

export interface WatchHistoryEntry {
  id: string;
  watchedAt: Date;
  isRewatch: boolean;
  movie?: {
    id: string;
    title: string;
    posterPath: string | null;
    releaseDate: string | null;
    externalId: string;
  };
  show?: {
    id: string;
    name: string;
    posterPath: string | null;
    externalId: string;
  };
  episode?: {
    id: string;
    name: string | null;
    episodeNumber: number;
    seasonNumber: number;
  };
}

export interface StatsSummary {
  moviesWatched: number;
  showsWatched: number;
  episodesWatched: number;
  totalWatchTimeMinutes: number;
  moviesThisYear: number;
  episodesThisYear: number;
  topGenres: Array<{ genre: string; count: number }>;
  averageRating: number;
}

/** A scheduled episode, from TMDB's next/last_episode_to_air. */
export interface UpcomingEpisode {
  id: number;
  name: string;
  overview: string;
  airDate: string | null;
  episodeNumber: number;
  seasonNumber: number;
  stillPath: string | null;
  runtime: number | null;
}
