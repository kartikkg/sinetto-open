import type {
  MovieResult,
  MovieListItem,
  TVShowResult,
  TVShowListItem,
  SeasonDetail,
  PersonResult,
  SearchResults,
  PaginatedResult,
  MediaGenre,
} from "@/types";

// Abstract provider interface — swap implementations without touching the app
export interface EntertainmentProvider {
  // Search
  search(query: string, page?: number): Promise<SearchResults>;
  searchMovies(query: string, page?: number): Promise<PaginatedResult<MovieListItem>>;
  searchShows(query: string, page?: number): Promise<PaginatedResult<TVShowListItem>>;

  // Movies
  getMovie(externalId: string): Promise<MovieResult>;
  getTrendingMovies(timeWindow?: "day" | "week", page?: number): Promise<PaginatedResult<MovieListItem>>;
  getPopularMovies(page?: number): Promise<PaginatedResult<MovieListItem>>;
  getTopRatedMovies(page?: number): Promise<PaginatedResult<MovieListItem>>;
  /** Popular movies first released on or after `fromDate` ("YYYY-MM-DD"), within the next few months. */
  getUpcomingMovieReleases(fromDate: string, page?: number): Promise<PaginatedResult<MovieListItem>>;
  getNowPlayingMovies(page?: number): Promise<PaginatedResult<MovieListItem>>;
  getSimilarMovies(externalId: string, page?: number): Promise<PaginatedResult<MovieListItem>>;
  getMovieRecommendations(externalId: string, page?: number): Promise<PaginatedResult<MovieListItem>>;
  getMoviesByGenre(genreId: number, page?: number): Promise<PaginatedResult<MovieListItem>>;

  // TV Shows
  getShow(externalId: string): Promise<TVShowResult>;
  getTrendingShows(timeWindow?: "day" | "week", page?: number): Promise<PaginatedResult<TVShowListItem>>;
  getPopularShows(page?: number): Promise<PaginatedResult<TVShowListItem>>;
  getTopRatedShows(page?: number): Promise<PaginatedResult<TVShowListItem>>;
  getAiringTodayShows(page?: number): Promise<PaginatedResult<TVShowListItem>>;
  getOnAirShows(page?: number): Promise<PaginatedResult<TVShowListItem>>;
  getSimilarShows(externalId: string, page?: number): Promise<PaginatedResult<TVShowListItem>>;
  getShowRecommendations(externalId: string, page?: number): Promise<PaginatedResult<TVShowListItem>>;
  getShowsByGenre(genreId: number, page?: number): Promise<PaginatedResult<TVShowListItem>>;
  getSeason(showExternalId: string, seasonNumber: number): Promise<SeasonDetail>;

  // People
  getPerson(externalId: string): Promise<PersonResult>;
  getPopularPeople(page?: number): Promise<PaginatedResult<{
    id: number; name: string; profilePath: string | null;
    knownForDepartment: string; popularity: number;
  }>>;

  // Genres
  getMovieGenres(): Promise<MediaGenre[]>;
  getShowGenres(): Promise<MediaGenre[]>;

  // Images
  getImageUrl(path: string, size?: string): string;
  getBackdropUrl(path: string, size?: string): string;
  getProfileUrl(path: string, size?: string): string;
}
