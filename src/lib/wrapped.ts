import { prisma } from "@/lib/db/client";
import { backfillGenres } from "@/lib/db/title-genres";
import { dayKey, yearIn, yearRange } from "@/lib/time-zone";

/**
 * A user's year in review, built from their watch history. Dates are when a
 * title was *logged* as watched (marking a whole season at once logs it all
 * on that day), so day-level stats are worded as "logged" in the UI.
 * Years, months and days are the viewer's, in the time zone passed in: a
 * binge at 11pm in Los Angeles counts on that evening, not tomorrow in UTC.
 */

export interface WrappedTitle {
  id: string; // TMDB id
  name: string;
  posterPath: string | null;
  backdropPath: string | null;
}

export interface WrappedData {
  year: number;
  /** True while the year is still in progress. */
  partial: boolean;
  minutes: number;
  episodes: number;
  movies: number;
  shows: number;
  topGenres: Array<{ name: string; minutes: number; share: number }>;
  topShows: Array<WrappedTitle & { episodes: number; minutes: number }>;
  films: Array<WrappedTitle & { minutes: number }>;
  /** Titles logged in each month, January first. */
  months: number[];
  busiestMonth: { index: number; count: number } | null;
  /** `date` fields are the viewer's calendar dates, "YYYY-MM-DD". */
  firstWatch: (WrappedTitle & { kind: "movie" | "tv"; date: string }) | null;
  biggestBinge: { show: WrappedTitle; episodes: number; date: string } | null;
  longestStreak: number;
  seriesShare: number;
  personality: { title: string; blurb: string };
}

/** Typical lengths for titles TMDB gave no runtime for. */
export const DEFAULT_EPISODE_MINUTES = 42;
export const DEFAULT_MOVIE_MINUTES = 110;

/**
 * TMDB's series genres are broader combinations of its film genres. Splitting
 * them lets a year of films and series share one genre ranking.
 */
export const SERIES_GENRE_PARTS: Record<string, string[]> = {
  "Action & Adventure": ["Action", "Adventure"],
  "Sci-Fi & Fantasy": ["Science Fiction", "Fantasy"],
  "War & Politics": ["War", "Politics"],
};

const PERSONAS: Record<string, string> = {
  Action: "Adrenaline Chaser",
  Adventure: "Born Adventurer",
  Animation: "Animation Aficionado",
  Comedy: "Comedy Connoisseur",
  Crime: "Case Cracker",
  Documentary: "Truth Seeker",
  Drama: "Drama Devotee",
  Family: "Family Movie Night Captain",
  Fantasy: "Realm Wanderer",
  History: "Time Traveller",
  Horror: "Fearless Night Owl",
  Music: "Soundtrack Soul",
  Mystery: "Clue Collector",
  Romance: "Hopeless Romantic",
  "Science Fiction": "Sci-Fi Explorer",
  Thriller: "Edge-of-Your-Seat Addict",
  War: "Frontline Historian",
  Western: "Frontier Rider",
  Politics: "Power Player",
  Reality: "Reality Insider",
  Kids: "Forever Young",
};

export async function getWrappedYears(userId: string, timeZone: string): Promise<number[]> {
  const first = await prisma.watchHistory.findFirst({
    where: { userId },
    orderBy: { watchedAt: "asc" },
    select: { watchedAt: true },
  });
  if (!first) return [];
  const current = yearIn(Date.now(), timeZone);
  const years: number[] = [];
  for (let y = current; y >= yearIn(first.watchedAt, timeZone); y--) years.push(y);
  return years;
}

const GENRES = { select: { genre: { select: { name: true } } } } as const;
const TITLE = { id: true, externalId: true, posterPath: true, backdropPath: true, genres: GENRES } as const;

async function loadYear(userId: string, year: number, timeZone: string) {
  return prisma.watchHistory.findMany({
    where: { userId, watchedAt: yearRange(year, timeZone) },
    orderBy: { watchedAt: "asc" },
    select: {
      watchedAt: true,
      movie: { select: { ...TITLE, title: true, runtime: true } },
      // Episodes reach their show through the season.
      episode: { select: { runtime: true, season: { select: { show: { select: { ...TITLE, name: true } } } } } },
    },
  });
}

export async function getWrapped(userId: string, year: number, timeZone: string): Promise<WrappedData | null> {
  let history = await loadYear(userId, year, timeZone);
  if (history.length === 0) return null;

  // Titles stored before genres were recorded: fill them in, then re-read.
  const missing = new Map<string, { kind: "movie" | "tv"; id: string; externalId: string }>();
  for (const h of history) {
    const title = h.movie ?? h.episode?.season.show;
    if (title && title.genres.length === 0) {
      missing.set(title.id, { kind: h.movie ? "movie" : "tv", id: title.id, externalId: title.externalId });
    }
  }
  if (missing.size > 0) {
    await backfillGenres([...missing.values()]);
    history = await loadYear(userId, year, timeZone);
  }

  const genreMinutes = new Map<string, number>();
  const shows = new Map<string, WrappedTitle & { episodes: number; minutes: number }>();
  const films: Array<WrappedTitle & { minutes: number }> = [];
  const months = Array<number>(12).fill(0);
  const days = new Set<string>();
  const bingeCounts = new Map<string, number>();
  let episodeMinutes = 0;
  let movieMinutes = 0;
  let episodes = 0;

  const addGenres = (names: string[], minutes: number) => {
    const parts = new Set(names.flatMap((n) => SERIES_GENRE_PARTS[n] ?? [n]));
    for (const name of parts) genreMinutes.set(name, (genreMinutes.get(name) ?? 0) + minutes);
  };

  for (const h of history) {
    const day = dayKey(h.watchedAt, timeZone);
    months[Number(day.slice(5, 7)) - 1]++;
    days.add(day);

    if (h.movie) {
      const minutes = h.movie.runtime ?? DEFAULT_MOVIE_MINUTES;
      movieMinutes += minutes;
      films.push({ id: h.movie.externalId, name: h.movie.title, posterPath: h.movie.posterPath, backdropPath: h.movie.backdropPath, minutes });
      addGenres(h.movie.genres.map((g) => g.genre.name), minutes);
    } else if (h.episode) {
      const show = h.episode.season.show;
      const minutes = h.episode.runtime ?? DEFAULT_EPISODE_MINUTES;
      episodeMinutes += minutes;
      episodes++;
      const entry = shows.get(show.id) ?? { id: show.externalId, name: show.name, posterPath: show.posterPath, backdropPath: show.backdropPath, episodes: 0, minutes: 0 };
      entry.episodes++;
      entry.minutes += minutes;
      shows.set(show.id, entry);
      addGenres(show.genres.map((g) => g.genre.name), minutes);
      const bingeKey = `${show.id}|${day}`;
      bingeCounts.set(bingeKey, (bingeCounts.get(bingeKey) ?? 0) + 1);
    }
  }

  const minutes = episodeMinutes + movieMinutes;
  const topGenres = [...genreMinutes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, m]) => ({ name, minutes: m, share: minutes > 0 ? m / minutes : 0 }));
  const topShows = [...shows.values()].sort((a, b) => b.episodes - a.episodes || b.minutes - a.minutes).slice(0, 5);

  const peak = months.reduce((best, count, index) => (count > (best?.count ?? 0) ? { index, count } : best), null as { index: number; count: number } | null);

  let biggestBinge: WrappedData["biggestBinge"] = null;
  for (const [key, count] of bingeCounts) {
    if (count < 3 || count <= (biggestBinge?.episodes ?? 0)) continue;
    const [showId, date] = key.split("|");
    const show = shows.get(showId)!;
    biggestBinge = {
      show: { id: show.id, name: show.name, posterPath: show.posterPath, backdropPath: show.backdropPath },
      episodes: count,
      date,
    };
  }

  const first = history[0];
  const firstShow = first.episode?.season.show;
  const firstTitle = first.movie
    ? { kind: "movie" as const, id: first.movie.externalId, name: first.movie.title, posterPath: first.movie.posterPath, backdropPath: first.movie.backdropPath }
    : firstShow
      ? { kind: "tv" as const, id: firstShow.externalId, name: firstShow.name, posterPath: firstShow.posterPath, backdropPath: firstShow.backdropPath }
      : null;

  const seriesShare = minutes > 0 ? episodeMinutes / minutes : 0;

  return {
    year,
    partial: year === yearIn(Date.now(), timeZone),
    minutes,
    episodes,
    movies: films.length,
    shows: shows.size,
    topGenres,
    topShows,
    films: films.reverse().slice(0, 12),
    months,
    busiestMonth: peak,
    firstWatch: firstTitle ? { ...firstTitle, date: dayKey(first.watchedAt, timeZone) } : null,
    biggestBinge,
    longestStreak: longestRun([...days].sort()),
    seriesShare,
    personality: personaFor(topGenres[0]?.name, seriesShare, minutes),
  };
}

function longestRun(sortedDays: string[]) {
  let best = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of sortedDays) {
    const t = Date.parse(day);
    run = previous !== null && t - previous === 86_400_000 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = t;
  }
  return best;
}

function personaFor(genre: string | undefined, seriesShare: number, minutes: number) {
  if (minutes < 120 || !genre) {
    return { title: "The Curious Newcomer", blurb: "You're just getting started — a whole world of stories is waiting." };
  }
  const title = `The ${PERSONAS[genre] ?? `${genre} Enthusiast`}`;
  const blurb =
    seriesShare >= 0.75
      ? `Series are your home turf: ${Math.round(seriesShare * 100)}% of your time went on episodes, and ${genre.toLowerCase()} kept pulling you back.`
      : seriesShare <= 0.35
        ? `A film-first viewer: ${Math.round((1 - seriesShare) * 100)}% of your time went to movies, with ${genre.toLowerCase()} leading the way.`
        : `Equally at home with a film or a season, you kept coming back to ${genre.toLowerCase()}.`;
  return { title, blurb };
}
