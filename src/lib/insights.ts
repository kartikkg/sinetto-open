import { prisma } from "@/lib/db/client";
import { addDaysToKey, daysBetweenKeys, dayKey, todayKey } from "@/lib/time-zone";
import { DEFAULT_EPISODE_MINUTES, DEFAULT_MOVIE_MINUTES, SERIES_GENRE_PARTS } from "@/lib/wrapped";

/**
 * All-time statistics: every year of watching, genres, a year of
 * daily activity, streaks, the series that took the most time, and how the
 * person rates. Built from watch history (and logged rewatches), in the
 * viewer's time zone, with the same runtime estimates as Wrapped.
 */

export interface Insights {
  years: Array<{ year: number; minutes: number; films: number; episodes: number }>;
  genres: Array<{ name: string; minutes: number; share: number }>;
  /** The last 53 weeks, Monday first; `count` is titles logged that day. */
  heatmap: Array<{ date: string; count: number }>;
  heatmapMax: number;
  streak: { longest: number; current: number };
  weekdays: number[];
  topSeries: Array<{ id: string; name: string; posterPath: string | null; episodes: number; minutes: number }>;
  ratings: number[];
  ratingCount: number;
  rewatches: number;
}

const GENRES = { select: { genre: { select: { name: true } } } } as const;

export async function getInsights(userId: string, timeZone: string): Promise<Insights> {
  const [history, rewatches, ratings] = await Promise.all([
    prisma.watchHistory.findMany({
      where: { userId },
      select: {
        watchedAt: true,
        movie: { select: { runtime: true, genres: GENRES } },
        episode: { select: { runtime: true, season: { select: { show: { select: { id: true, externalId: true, name: true, posterPath: true, genres: GENRES } } } } } },
      },
    }),
    prisma.rewatch.findMany({
      where: { userId },
      select: {
        watchedAt: true,
        seasonNumber: true,
        movie: { select: { runtime: true, genres: GENRES } },
        show: { select: { id: true, externalId: true, name: true, posterPath: true, genres: GENRES } },
      },
    }),
    prisma.rating.findMany({ where: { userId }, select: { value: true } }),
  ]);

  const years = new Map<number, { minutes: number; films: number; episodes: number }>();
  const genreMinutes = new Map<string, number>();
  const perDay = new Map<string, number>();
  const series = new Map<string, Insights["topSeries"][number]>();
  const weekdays = Array<number>(7).fill(0);
  let totalMinutes = 0;

  const addGenres = (names: string[], minutes: number) => {
    for (const name of new Set(names.flatMap((n) => SERIES_GENRE_PARTS[n] ?? [n]))) genreMinutes.set(name, (genreMinutes.get(name) ?? 0) + minutes);
  };
  /** One logged title; a rewatched season or series is one log of `count` episodes. */
  const log = (at: Date, minutes: number, kind: "film" | "episode", count = 1) => {
    const day = dayKey(at, timeZone);
    const year = Number(day.slice(0, 4));
    const entry = years.get(year) ?? { minutes: 0, films: 0, episodes: 0 };
    entry.minutes += minutes;
    if (kind === "film") entry.films += count;
    else entry.episodes += count;
    years.set(year, entry);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    // Monday = 0: getUTCDay of the calendar date, shifted.
    weekdays[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7]++;
    totalMinutes += minutes;
  };

  for (const h of history) {
    if (h.movie) {
      const minutes = h.movie.runtime ?? DEFAULT_MOVIE_MINUTES;
      log(h.watchedAt, minutes, "film");
      addGenres(h.movie.genres.map((g) => g.genre.name), minutes);
    } else if (h.episode) {
      const minutes = h.episode.runtime ?? DEFAULT_EPISODE_MINUTES;
      const show = h.episode.season.show;
      log(h.watchedAt, minutes, "episode");
      addGenres(show.genres.map((g) => g.genre.name), minutes);
      const entry = series.get(show.id) ?? { id: show.externalId, name: show.name, posterPath: show.posterPath, episodes: 0, minutes: 0 };
      entry.episodes++;
      entry.minutes += minutes;
      series.set(show.id, entry);
    }
  }
  // A rewatched season or series counts every aired episode in it.
  const showIds = [...new Set(rewatches.flatMap((r) => (r.show ? [r.show.id] : [])))];
  const rewatchedEpisodes = showIds.length
    ? await prisma.episode.findMany({ where: { showId: { in: showIds }, seasonNumber: { gt: 0 }, airDate: { lte: new Date() } }, select: { showId: true, seasonNumber: true, runtime: true } })
    : [];
  const span = (showId: string, season: number | null) => {
    const episodes = rewatchedEpisodes.filter((e) => e.showId === showId && (season === null || e.seasonNumber === season));
    return { count: episodes.length, minutes: episodes.reduce((sum, e) => sum + (e.runtime ?? DEFAULT_EPISODE_MINUTES), 0) };
  };
  for (const r of rewatches) {
    if (r.movie) {
      const minutes = r.movie.runtime ?? DEFAULT_MOVIE_MINUTES;
      log(r.watchedAt, minutes, "film");
      addGenres(r.movie.genres.map((g) => g.genre.name), minutes);
    } else if (r.show) {
      const { count, minutes } = span(r.show.id, r.seasonNumber);
      if (count === 0) continue;
      log(r.watchedAt, minutes, "episode", count);
      addGenres(r.show.genres.map((g) => g.genre.name), minutes);
      const entry = series.get(r.show.id) ?? { id: r.show.externalId, name: r.show.name, posterPath: r.show.posterPath, episodes: 0, minutes: 0 };
      entry.episodes += count;
      entry.minutes += minutes;
      series.set(r.show.id, entry);
    }
  }

  // A year of days ending today, starting on a Monday so weeks line up in columns.
  const today = todayKey(timeZone);
  const todayWeekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const start = addDaysToKey(today, -(52 * 7 + todayWeekday));
  const heatmap: Insights["heatmap"] = [];
  for (let key = start; daysBetweenKeys(key, today) >= 0; key = addDaysToKey(key, 1)) heatmap.push({ date: key, count: perDay.get(key) ?? 0 });

  const ratingCounts = Array<number>(10).fill(0);
  for (const r of ratings) if (r.value >= 1 && r.value <= 10) ratingCounts[r.value - 1]++;

  return {
    years: [...years.entries()].sort((a, b) => b[0] - a[0]).map(([year, v]) => ({ year, ...v })),
    genres: [...genreMinutes.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, minutes]) => ({ name, minutes, share: totalMinutes > 0 ? minutes / totalMinutes : 0 })),
    heatmap,
    heatmapMax: Math.max(0, ...heatmap.map((d) => d.count)),
    streak: streaks([...perDay.keys()].sort(), today),
    weekdays,
    topSeries: [...series.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 6),
    ratings: ratingCounts,
    ratingCount: ratings.length,
    rewatches: rewatches.length,
  };
}

/** Longest run of consecutive days with something logged, and the run ending today (or yesterday). */
function streaks(days: string[], today: string) {
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of days) {
    run = previous && daysBetweenKeys(previous, day) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  // The current streak survives until the end of today even if nothing's logged yet.
  const last = days.at(-1);
  const current = last && daysBetweenKeys(last, today) <= 1 ? run : 0;
  return { longest, current };
}
