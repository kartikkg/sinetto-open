import type { EntertainmentProvider } from "./entertainment-provider";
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
  CastMember,
  CrewMember,
  Video,
  UpcomingEpisode,
} from "@/types";

import { ProviderError } from "./errors";
import { addDaysToKey } from "@/lib/time-zone";

/**
 * TMDB serves the same API from two domains. api.tmdb.org comes first: some
 * ISPs (Reliance Jio, for one) hijack DNS for api.themoviedb.org or reset its
 * connections, while api.tmdb.org connects normally. Retries alternate between
 * the two, so trouble with either one doesn't take the catalogue down.
 */
const TMDB_API_BASES = ["https://api.tmdb.org/3", "https://api.themoviedb.org/3"];
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

/** How far ahead upcoming movie releases are looked for. */
const UPCOMING_WINDOW_DAYS = 90;

/**
 * How long one attempt may take. Without a limit, a connection that's
 * accepted and then goes quiet (as some ISPs do to TMDB) waits Node's
 * 5-minute default, per attempt, and the page waits with it.
 */
const ATTEMPT_TIMEOUT_MS = 10_000;

/**
 * Retries dropped connections (ECONNRESET, timeouts) and TMDB/CDN 5xx
 * responses, switching domain each time. Without this a single dropped
 * connection blanks a whole row of the UI.
 */
async function fetchWithRetry(
  pathAndQuery: string,
  headers: Record<string, string>,
  attempts = 4
): Promise<Response> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    const url = `${TMDB_API_BASES[i % TMDB_API_BASES.length]}${pathAndQuery}`;
    try {
      const res = await fetch(url, { headers, next: { revalidate: 3600 }, signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS) });
      if (res.status < 500 || i === attempts - 1) return res;
      lastError = new ProviderError(res.status, `TMDB API error: ${res.status}`);
    } catch (err) {
      lastError = err;
    }
    // Backoff: 150ms, 300ms, 600ms. The first switch of domain is nearly
    // immediate, since a blocked domain won't recover by waiting.
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, 150 * 2 ** i));
  }
  throw lastError;
}

function mapEpisodeAir(e: TMDBEpisodeAir | null | undefined): UpcomingEpisode | null {
  if (!e) return null;
  return {
    id: e.id,
    name: e.name ?? '',
    overview: e.overview ?? '',
    airDate: e.air_date ?? null,
    episodeNumber: e.episode_number,
    seasonNumber: e.season_number,
    stillPath: e.still_path ?? null,
    runtime: e.runtime ?? null,
  };
}

export class TMDBProvider implements EntertainmentProvider {
  private readonly apiKey: string;
  private readonly accessToken: string;

  constructor() {
    const apiKey = process.env.TMDB_API_KEY;
    const accessToken = process.env.TMDB_ACCESS_TOKEN;
    if (!apiKey && !accessToken) {
      throw new Error(
        "TMDB credentials missing. Set TMDB_API_KEY or TMDB_ACCESS_TOKEN in .env.local"
      );
    }
    this.apiKey = apiKey ?? "";
    this.accessToken = accessToken ?? "";
  }

  private async fetch<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const query = new URLSearchParams();
    if (this.apiKey) query.set("api_key", this.apiKey);
    query.set("language", "en-US");
    Object.entries(params).forEach(([k, v]) => query.set(k, v));

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.accessToken) {
      headers["Authorization"] = `Bearer ${this.accessToken}`;
    }

    const res = await fetchWithRetry(`${path}?${query}`, headers);

    if (!res.ok) {
      throw new ProviderError(res.status, `TMDB API error: ${res.status} ${res.statusText} for ${path}`);
    }
    return res.json() as Promise<T>;
  }

  getImageUrl(path: string, size = "w500"): string {
    if (!path) return "/images/poster-placeholder.jpg";
    return `${TMDB_IMAGE_BASE}/${size}${path}`;
  }

  getBackdropUrl(path: string, size = "w1280"): string {
    if (!path) return "/images/backdrop-placeholder.jpg";
    return `${TMDB_IMAGE_BASE}/${size}${path}`;
  }

  getProfileUrl(path: string, size = "w185"): string {
    if (!path) return "/images/person-placeholder.jpg";
    return `${TMDB_IMAGE_BASE}/${size}${path}`;
  }

  // ── Search ──────────────────────────────────────────────────

  async search(query: string, page = 1): Promise<SearchResults> {
    const data = await this.fetch<{
      results: Array<{
        id: number; media_type: string; title?: string; name?: string;
        poster_path?: string; backdrop_path?: string; release_date?: string;
        first_air_date?: string; vote_average?: number; popularity?: number;
        overview?: string; genre_ids?: number[]; profile_path?: string;
        known_for_department?: string;
      }>;
      total_results: number; page: number; total_pages: number;
    }>("/search/multi", { query, page: String(page) });

    const movies: MovieListItem[] = [];
    const shows: TVShowListItem[] = [];
    const people: SearchResults["people"] = [];

    for (const r of data.results) {
      if (r.media_type === "movie") {
        movies.push(this.mapMovieListItem(r as TMDBMovieListItem));
      } else if (r.media_type === "tv") {
        shows.push(this.mapShowListItem(r as TMDBShowListItem));
      } else if (r.media_type === "person") {
        people.push({
          id: r.id,
          name: r.name ?? "",
          profilePath: r.profile_path ?? null,
          knownForDepartment: r.known_for_department ?? "",
          popularity: r.popularity ?? 0,
        });
      }
    }

    return {
      movies,
      shows,
      people,
      totalResults: data.total_results,
      page: data.page,
      totalPages: data.total_pages,
    };
  }

  async searchMovies(query: string, page = 1): Promise<PaginatedResult<MovieListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBMovieListItem>>(
      "/search/movie", { query, page: String(page) }
    );
    return {
      results: data.results.map(this.mapMovieListItem),
      page: data.page,
      totalPages: data.total_pages,
      totalResults: data.total_results,
    };
  }

  async searchShows(query: string, page = 1): Promise<PaginatedResult<TVShowListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBShowListItem>>(
      "/search/tv", { query, page: String(page) }
    );
    return {
      results: data.results.map(this.mapShowListItem),
      page: data.page,
      totalPages: data.total_pages,
      totalResults: data.total_results,
    };
  }

  // ── Movies ──────────────────────────────────────────────────

  async getMovie(externalId: string): Promise<MovieResult> {
    const data = await this.fetch<TMDBMovieDetail>(
      `/movie/${externalId}`,
      { append_to_response: "credits,videos,similar,recommendations,external_ids" }
    );
    return this.mapMovieDetail(data);
  }

  async getTrendingMovies(timeWindow: "day" | "week" = "week", page = 1): Promise<PaginatedResult<MovieListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBMovieListItem>>(
      `/trending/movie/${timeWindow}`,
      { page: String(page) }
    );
    return { results: data.results.map(this.mapMovieListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getPopularMovies(page = 1): Promise<PaginatedResult<MovieListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBMovieListItem>>("/movie/popular", { page: String(page) });
    return { results: data.results.map(this.mapMovieListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getTopRatedMovies(page = 1): Promise<PaginatedResult<MovieListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBMovieListItem>>("/movie/top_rated", { page: String(page) });
    return { results: data.results.map(this.mapMovieListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  /**
   * Not /movie/upcoming: that matches regional release dates, so it returns
   * old films getting a release somewhere, whose (primary) release_date is
   * long past. Sorting by date instead of popularity surfaces thousands of
   * obscure, mostly poster-less entries.
   */
  async getUpcomingMovieReleases(fromDate: string, page = 1): Promise<PaginatedResult<MovieListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBMovieListItem>>("/discover/movie", {
      "primary_release_date.gte": fromDate,
      "primary_release_date.lte": addDaysToKey(fromDate, UPCOMING_WINDOW_DAYS),
      sort_by: "popularity.desc",
      page: String(page),
    });
    return { results: data.results.map(this.mapMovieListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getNowPlayingMovies(page = 1): Promise<PaginatedResult<MovieListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBMovieListItem>>("/movie/now_playing", { page: String(page) });
    return { results: data.results.map(this.mapMovieListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getSimilarMovies(externalId: string, page = 1): Promise<PaginatedResult<MovieListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBMovieListItem>>(`/movie/${externalId}/similar`, { page: String(page) });
    return { results: data.results.map(this.mapMovieListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getMovieRecommendations(externalId: string, page = 1): Promise<PaginatedResult<MovieListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBMovieListItem>>(`/movie/${externalId}/recommendations`, { page: String(page) });
    return { results: data.results.map(this.mapMovieListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getMoviesByGenre(genreId: number, page = 1): Promise<PaginatedResult<MovieListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBMovieListItem>>(
      "/discover/movie", { with_genres: String(genreId), page: String(page), sort_by: "popularity.desc" }
    );
    return { results: data.results.map(this.mapMovieListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  // ── TV Shows ────────────────────────────────────────────────

  async getShow(externalId: string): Promise<TVShowResult> {
    const data = await this.fetch<TMDBShowDetail>(
      `/tv/${externalId}`,
      // TV detail omits imdb_id; external_ids carries it.
      { append_to_response: "credits,videos,similar,recommendations,external_ids" }
    );
    return this.mapShowDetail(data);
  }

  async getTrendingShows(timeWindow: "day" | "week" = "week", page = 1): Promise<PaginatedResult<TVShowListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBShowListItem>>(`/trending/tv/${timeWindow}`, {
      page: String(page),
    });
    return { results: data.results.map(this.mapShowListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getPopularShows(page = 1): Promise<PaginatedResult<TVShowListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBShowListItem>>("/tv/popular", { page: String(page) });
    return { results: data.results.map(this.mapShowListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getTopRatedShows(page = 1): Promise<PaginatedResult<TVShowListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBShowListItem>>("/tv/top_rated", { page: String(page) });
    return { results: data.results.map(this.mapShowListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getAiringTodayShows(page = 1): Promise<PaginatedResult<TVShowListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBShowListItem>>("/tv/airing_today", { page: String(page) });
    return { results: data.results.map(this.mapShowListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getOnAirShows(page = 1): Promise<PaginatedResult<TVShowListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBShowListItem>>("/tv/on_the_air", { page: String(page) });
    return { results: data.results.map(this.mapShowListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getSimilarShows(externalId: string, page = 1): Promise<PaginatedResult<TVShowListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBShowListItem>>(`/tv/${externalId}/similar`, { page: String(page) });
    return { results: data.results.map(this.mapShowListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getShowRecommendations(externalId: string, page = 1): Promise<PaginatedResult<TVShowListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBShowListItem>>(`/tv/${externalId}/recommendations`, { page: String(page) });
    return { results: data.results.map(this.mapShowListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getShowsByGenre(genreId: number, page = 1): Promise<PaginatedResult<TVShowListItem>> {
    const data = await this.fetch<TMDBPaginatedResponse<TMDBShowListItem>>(
      "/discover/tv", { with_genres: String(genreId), page: String(page), sort_by: "popularity.desc" }
    );
    return { results: data.results.map(this.mapShowListItem), page: data.page, totalPages: data.total_pages, totalResults: data.total_results };
  }

  async getSeason(showExternalId: string, seasonNumber: number): Promise<SeasonDetail> {
    const data = await this.fetch<TMDBSeasonDetail>(`/tv/${showExternalId}/season/${seasonNumber}`);
    return {
      id: data.id,
      seasonNumber: data.season_number,
      name: data.name,
      overview: data.overview,
      posterPath: data.poster_path,
      airDate: data.air_date,
      episodeCount: data.episodes?.length ?? 0,
      episodes: (data.episodes ?? []).map((ep) => ({
        id: ep.id,
        episodeNumber: ep.episode_number,
        seasonNumber: ep.season_number,
        name: ep.name,
        overview: ep.overview,
        stillPath: ep.still_path,
        airDate: ep.air_date,
        runtime: ep.runtime ?? null,
        voteAverage: ep.vote_average,
        voteCount: ep.vote_count,
      })),
    };
  }

  // ── People ──────────────────────────────────────────────────

  async getPerson(externalId: string): Promise<PersonResult> {
    const data = await this.fetch<TMDBPersonDetail>(
      `/person/${externalId}`,
      { append_to_response: "movie_credits,tv_credits" }
    );
    return {
      id: data.id,
      name: data.name,
      biography: data.biography,
      profilePath: data.profile_path,
      birthday: data.birthday,
      deathday: data.deathday,
      placeOfBirth: data.place_of_birth,
      popularity: data.popularity,
      knownForDepartment: data.known_for_department,
      movieCredits: (data.movie_credits?.cast ?? []).slice(0, 20).map((m) => ({
        ...this.mapMovieListItem(m),
        character: m.character,
      })),
      tvCredits: (data.tv_credits?.cast ?? []).slice(0, 20).map((s) => ({
        ...this.mapShowListItem(s),
        character: s.character,
      })),
      externalSource: "tmdb",
    };
  }

  async getPopularPeople(page = 1) {
    const data = await this.fetch<TMDBPaginatedResponse<{
      id: number; name: string; profile_path: string | null;
      known_for_department: string; popularity: number;
    }>>("/person/popular", { page: String(page) });
    return {
      results: data.results.map((p) => ({
        id: p.id,
        name: p.name,
        profilePath: p.profile_path,
        knownForDepartment: p.known_for_department,
        popularity: p.popularity,
      })),
      page: data.page,
      totalPages: data.total_pages,
      totalResults: data.total_results,
    };
  }

  // ── Genres ──────────────────────────────────────────────────

  async getMovieGenres(): Promise<MediaGenre[]> {
    const data = await this.fetch<{ genres: Array<{ id: number; name: string }> }>("/genre/movie/list");
    return data.genres;
  }

  async getShowGenres(): Promise<MediaGenre[]> {
    const data = await this.fetch<{ genres: Array<{ id: number; name: string }> }>("/genre/tv/list");
    return data.genres;
  }

  // ── Mappers ─────────────────────────────────────────────────

  private mapMovieListItem = (r: TMDBMovieListItem): MovieListItem => ({
    id: r.id,
    title: r.title ?? r.original_title ?? "",
    posterPath: r.poster_path ?? null,
    backdropPath: r.backdrop_path ?? null,
    releaseDate: r.release_date ?? "",
    voteAverage: r.vote_average ?? 0,
    popularity: r.popularity ?? 0,
    overview: r.overview ?? "",
    genreIds: r.genre_ids ?? [],
    externalSource: "tmdb",
  });

  private mapShowListItem = (r: TMDBShowListItem): TVShowListItem => ({
    id: r.id,
    name: r.name ?? r.original_name ?? "",
    posterPath: r.poster_path ?? null,
    backdropPath: r.backdrop_path ?? null,
    firstAirDate: r.first_air_date ?? "",
    voteAverage: r.vote_average ?? 0,
    popularity: r.popularity ?? 0,
    overview: r.overview ?? "",
    genreIds: r.genre_ids ?? [],
    externalSource: "tmdb",
  });

  private mapMovieDetail(data: TMDBMovieDetail): MovieResult {
    const cast: CastMember[] = (data.credits?.cast ?? []).slice(0, 20).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profilePath: c.profile_path,
      order: c.order,
    }));

    const crew: CrewMember[] = (data.credits?.crew ?? [])
      .filter((c) => ["Director", "Writer", "Screenplay", "Producer"].includes(c.job))
      .map((c) => ({
        id: c.id,
        name: c.name,
        job: c.job,
        department: c.department,
        profilePath: c.profile_path,
      }));

    const videos: Video[] = (data.videos?.results ?? [])
      .filter((v) => v.site === "YouTube")
      .map((v) => ({
        key: v.key,
        site: v.site,
        type: v.type,
        name: v.name,
        official: v.official,
      }));

    return {
      id: data.id,
      title: data.title,
      originalTitle: data.original_title,
      overview: data.overview ?? "",
      posterPath: data.poster_path ?? null,
      backdropPath: data.backdrop_path ?? null,
      releaseDate: data.release_date ?? "",
      runtime: data.runtime ?? null,
      genres: data.genres ?? [],
      voteAverage: data.vote_average ?? 0,
      voteCount: data.vote_count ?? 0,
      popularity: data.popularity ?? 0,
      adult: data.adult ?? false,
      status: data.status ?? "",
      tagline: data.tagline ?? "",
      budget: data.budget ?? 0,
      revenue: data.revenue ?? 0,
      originalLanguage: data.original_language ?? "",
      imdbId: data.imdb_id ?? null,
      cast,
      crew,
      videos,
      similar: (data.similar?.results ?? []).slice(0, 12).map(this.mapMovieListItem),
      recommendations: (data.recommendations?.results ?? []).slice(0, 12).map(this.mapMovieListItem),
      externalSource: "tmdb",
    };
  }

  private mapShowDetail(data: TMDBShowDetail): TVShowResult {
    const cast: CastMember[] = (data.credits?.cast ?? []).slice(0, 20).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profilePath: c.profile_path,
      order: c.order,
    }));

    const creators: CrewMember[] = (data.created_by ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      job: "Creator",
      department: "Creating",
      profilePath: c.profile_path,
    }));

    const videos: Video[] = (data.videos?.results ?? [])
      .filter((v) => v.site === "YouTube")
      .map((v) => ({
        key: v.key,
        site: v.site,
        type: v.type,
        name: v.name,
        official: v.official,
      }));

    return {
      id: data.id,
      name: data.name,
      originalName: data.original_name,
      overview: data.overview ?? "",
      posterPath: data.poster_path ?? null,
      backdropPath: data.backdrop_path ?? null,
      firstAirDate: data.first_air_date ?? "",
      lastAirDate: data.last_air_date ?? "",
      status: data.status ?? "",
      type: data.type ?? "",
      genres: data.genres ?? [],
      voteAverage: data.vote_average ?? 0,
      voteCount: data.vote_count ?? 0,
      popularity: data.popularity ?? 0,
      numberOfSeasons: data.number_of_seasons ?? 0,
      numberOfEpisodes: data.number_of_episodes ?? 0,
      imdbId: data.external_ids?.imdb_id ?? null,
      nextEpisodeToAir: mapEpisodeAir(data.next_episode_to_air),
      lastEpisodeToAir: mapEpisodeAir(data.last_episode_to_air),
      networks: (data.networks ?? []).map((n) => ({
        id: n.id,
        name: n.name,
        logoPath: n.logo_path ?? null,
      })),
      originalLanguage: data.original_language ?? "",
      creators,
      cast,
      videos,
      seasons: (data.seasons ?? [])
        .filter((s) => s.season_number > 0)
        .map((s) => ({
          id: s.id,
          seasonNumber: s.season_number,
          name: s.name,
          overview: s.overview ?? "",
          posterPath: s.poster_path ?? null,
          airDate: s.air_date ?? "",
          episodeCount: s.episode_count ?? 0,
        })),
      similar: (data.similar?.results ?? []).slice(0, 12).map(this.mapShowListItem),
      recommendations: (data.recommendations?.results ?? []).slice(0, 12).map(this.mapShowListItem),
      externalSource: "tmdb",
    };
  }
}

// ── TMDB internal types ──────────────────────────────────────

interface TMDBPaginatedResponse<T> {
  results: T[];
  page: number;
  total_pages: number;
  total_results: number;
}

interface TMDBMovieListItem {
  id: number;
  title?: string;
  original_title?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  vote_average?: number;
  popularity?: number;
  overview?: string;
  genre_ids?: number[];
  character?: string;
}

interface TMDBShowListItem {
  id: number;
  name?: string;
  original_name?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  first_air_date?: string;
  vote_average?: number;
  popularity?: number;
  overview?: string;
  genre_ids?: number[];
  character?: string;
}

interface TMDBMovieDetail {
  id: number;
  title: string;
  original_title: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  runtime?: number | null;
  genres?: Array<{ id: number; name: string }>;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  adult?: boolean;
  status?: string;
  tagline?: string;
  budget?: number;
  revenue?: number;
  original_language?: string;
  imdb_id?: string | null;
  credits?: {
    cast: Array<{ id: number; name: string; character: string; profile_path: string | null; order: number }>;
    crew: Array<{ id: number; name: string; job: string; department: string; profile_path: string | null }>;
  };
  videos?: { results: Array<{ key: string; site: string; type: string; name: string; official: boolean }> };
  similar?: TMDBPaginatedResponse<TMDBMovieListItem>;
  recommendations?: TMDBPaginatedResponse<TMDBMovieListItem>;
}

interface TMDBEpisodeAir {
  id: number;
  name?: string;
  overview?: string;
  air_date?: string | null;
  episode_number: number;
  season_number: number;
  still_path?: string | null;
  runtime?: number | null;
}

interface TMDBShowDetail {
  external_ids?: { imdb_id?: string | null };
  next_episode_to_air?: TMDBEpisodeAir | null;
  last_episode_to_air?: TMDBEpisodeAir | null;
  id: number;
  name: string;
  original_name: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  first_air_date?: string;
  last_air_date?: string;
  status?: string;
  type?: string;
  genres?: Array<{ id: number; name: string }>;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  number_of_seasons?: number;
  number_of_episodes?: number;
  original_language?: string;
  networks?: Array<{ id: number; name: string; logo_path?: string | null }>;
  created_by?: Array<{ id: number; name: string; profile_path: string | null }>;
  seasons?: Array<{
    id: number; season_number: number; name: string; overview?: string;
    poster_path?: string | null; air_date?: string; episode_count?: number;
  }>;
  credits?: {
    cast: Array<{ id: number; name: string; character: string; profile_path: string | null; order: number }>;
  };
  videos?: { results: Array<{ key: string; site: string; type: string; name: string; official: boolean }> };
  similar?: TMDBPaginatedResponse<TMDBShowListItem>;
  recommendations?: TMDBPaginatedResponse<TMDBShowListItem>;
}

interface TMDBSeasonDetail {
  id: number;
  season_number: number;
  name: string;
  overview: string;
  poster_path: string | null;
  air_date: string;
  episodes?: Array<{
    id: number;
    episode_number: number;
    season_number: number;
    name: string;
    overview: string;
    still_path: string | null;
    air_date: string;
    runtime?: number | null;
    vote_average: number;
    vote_count: number;
  }>;
}

interface TMDBPersonDetail {
  id: number;
  name: string;
  biography: string;
  profile_path: string | null;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  popularity: number;
  known_for_department: string;
  movie_credits?: {
    cast: Array<TMDBMovieListItem & { character: string }>;
  };
  tv_credits?: {
    cast: Array<TMDBShowListItem & { character: string }>;
  };
}
