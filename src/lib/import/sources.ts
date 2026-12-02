import { parseCsv } from "./csv";

/** What the browser sends to /api/user/import/external. */
export type ImportItem =
  | { type: "film"; title: string; year?: number; watchedAt?: string; rating?: number; rewatch?: boolean }
  | { type: "watchlist"; title: string; year?: number; kind?: "movie" | "tv" }
  | { type: "episodes"; show: string; year?: number; episodes: Array<{ season: number; episode: number; watchedAt?: string }> };

export interface ImportPlan {
  /** Sent first. */
  items: ImportItem[];
  /** Sent after `items`, once the films they refer to are in. */
  rewatches: ImportItem[];
  found: { films: number; ratings: number; rewatches: number; episodes: number; series: number; watchlist: number };
  /** One line per file: what it was used for, or that it wasn't. */
  files: string[];
}

const baseName = (path: string) => path.split("/").pop()!.toLowerCase();
const num = (s: string | undefined) => {
  const n = Number(s);
  return Number.isFinite(n) && s !== "" ? n : undefined;
};
const yearNum = (s: string | undefined) => {
  const n = num(s);
  return n && n >= 1870 && n <= 2100 ? n : undefined;
};

/**
 * Letterboxd's export: watched.csv, diary.csv, ratings.csv and watchlist.csv
 * (Name, Year, Date, plus Rating out of 5 and Rewatch). Ratings become
 * Sinetto's out of 10; diary rewatches become logged rewatches.
 */
export function fromLetterboxd(files: Map<string, string>): ImportPlan {
  const plan: ImportPlan = { items: [], rewatches: [], found: { films: 0, ratings: 0, rewatches: 0, episodes: 0, series: 0, watchlist: 0 }, files: [] };
  // Top-level files only: lists/, likes/, deleted/ hold other things with the same names.
  const top = (name: string) => [...files.entries()].find(([path]) => !path.includes("/") && baseName(path) === name)?.[1];

  const films = new Map<string, { title: string; year?: number; watchedAt?: string; rating?: number }>();
  const film = (name: string, year?: number) => {
    const key = `${name.toLowerCase()}|${year ?? ""}`;
    const existing = films.get(key) ?? { title: name, year };
    films.set(key, existing);
    return existing;
  };
  const earlier = (a?: string, b?: string) => (!a ? b : !b ? a : a < b ? a : b);

  const watched = top("watched.csv");
  if (watched) {
    const { rows } = parseCsv(watched);
    for (const r of rows) if (r.Name) film(r.Name, yearNum(r.Year)).watchedAt = earlier(film(r.Name, yearNum(r.Year)).watchedAt, r.Date || undefined);
    plan.files.push(`watched.csv: ${rows.length} films`);
  }
  const diary = top("diary.csv");
  if (diary) {
    const { rows } = parseCsv(diary);
    let rewatches = 0;
    for (const r of rows) {
      if (!r.Name) continue;
      const date = r["Watched Date"] || r.Date || undefined;
      if (/^yes$/i.test(r.Rewatch ?? "")) {
        plan.rewatches.push({ type: "film", title: r.Name, year: yearNum(r.Year), watchedAt: date, rewatch: true });
        rewatches++;
      } else {
        const f = film(r.Name, yearNum(r.Year));
        f.watchedAt = earlier(f.watchedAt, date);
      }
    }
    plan.found.rewatches = rewatches;
    plan.files.push(`diary.csv: ${rows.length} diary entries`);
  }
  const ratings = top("ratings.csv");
  if (ratings) {
    const { rows } = parseCsv(ratings);
    for (const r of rows) {
      const stars = num(r.Rating);
      if (!r.Name || !stars) continue;
      film(r.Name, yearNum(r.Year)).rating = Math.min(10, Math.max(1, Math.round(stars * 2)));
    }
    plan.files.push(`ratings.csv: ${rows.length} ratings`);
  }
  const watchlist = top("watchlist.csv");
  if (watchlist) {
    const { rows } = parseCsv(watchlist);
    for (const r of rows) if (r.Name) plan.items.push({ type: "watchlist", title: r.Name, year: yearNum(r.Year), kind: "movie" });
    plan.found.watchlist = rows.length;
    plan.files.push(`watchlist.csv: ${rows.length} films`);
  }

  for (const f of films.values()) {
    plan.items.unshift({ type: "film", title: f.title, year: f.year, watchedAt: f.watchedAt, rating: f.rating });
    if (f.rating) plan.found.ratings++;
  }
  plan.found.films = films.size;
  for (const [path] of files) {
    if (path.includes("/") || !["watched.csv", "diary.csv", "ratings.csv", "watchlist.csv"].includes(baseName(path))) plan.files.push(`${path}: not used`);
  }
  return plan;
}

const find = (headers: string[], ...patterns: RegExp[]) => {
  for (const p of patterns) {
    const i = headers.findIndex((h) => p.test(h.toLowerCase()));
    if (i >= 0) return i;
  }
  return -1;
};

/**
 * TV Time's data export. Its layout isn't documented, so columns are found by
 * name, with the positions an open-source TV Time importer relies on as a
 * fallback for seen_episode.csv and followed_tv_show.csv. Anything it can't
 * place is listed as not used rather than guessed at.
 */
export function fromTvTime(files: Map<string, string>): ImportPlan {
  const plan: ImportPlan = { items: [], rewatches: [], found: { films: 0, ratings: 0, rewatches: 0, episodes: 0, series: 0, watchlist: 0 }, files: [] };
  const byShow = new Map<string, Map<string, { season: number; episode: number; watchedAt?: string }>>();
  const followed = new Set<string>();

  for (const [path, text] of files) {
    const name = baseName(path);
    if (!name.endsWith(".csv")) continue;
    const { headers, raw } = parseCsv(text);
    const h = headers.map((x) => x.toLowerCase());

    let show = find(h, /^(tv_)?show_name$/, /^series_name$/, /show.*name/, /^tv_show$/);
    let season = find(h, /^episode_season_number$/, /^season(_number)?$/, /season/);
    let episode = find(h, /^episode_number$/, /^number$/, /^episode$/);
    let date = find(h, /^(watched|seen)_at$/, /^created_at$/, /date/);

    if (name.includes("seen_episode") && (show < 0 || season < 0 || episode < 0)) {
      [episode, date, season, show] = [0, 2, 3, 5];
    }
    if (show >= 0 && season >= 0 && episode >= 0) {
      let count = 0;
      for (const r of raw) {
        const s = num(r[season]);
        const e = num(r[episode]);
        const showName = r[show]?.trim();
        if (!showName || s === undefined || !e) continue;
        const eps = byShow.get(showName) ?? new Map();
        const key = `${s}:${e}`;
        const when = date >= 0 ? r[date] : undefined;
        const prior = eps.get(key);
        if (!prior || (when && (!prior.watchedAt || when < prior.watchedAt))) eps.set(key, { season: s, episode: e, watchedAt: when || prior?.watchedAt });
        byShow.set(showName, eps);
        count++;
      }
      plan.files.push(`${name}: ${count} watched episodes`);
      continue;
    }

    if (name.includes("follow") && (name.includes("show") || name.includes("tv"))) {
      let nameCol = find(h, /^(tv_)?show_name$/, /^name$/, /show.*name/);
      if (nameCol < 0) nameCol = 5;
      let n = 0;
      for (const r of raw) {
        const showName = r[nameCol]?.trim();
        if (showName) {
          followed.add(showName);
          n++;
        }
      }
      plan.files.push(`${name}: ${n} followed series`);
      continue;
    }

    if (name.includes("movie")) {
      const titleCol = find(h, /^movie_name$/, /^movie_title$/, /^title$/, /^name$/, /movie.*name/);
      if (titleCol >= 0) {
        const toWatch = name.includes("watchlist") || name.includes("to_watch") || h.some((x) => x.includes("watchlist"));
        const yearCol = find(h, /^year$/, /release.*year/);
        let n = 0;
        for (const r of raw) {
          const t = r[titleCol]?.trim();
          if (!t) continue;
          n++;
          if (toWatch) plan.items.push({ type: "watchlist", title: t, year: yearNum(r[yearCol]), kind: "movie" });
          else plan.items.push({ type: "film", title: t, year: yearNum(r[yearCol]), watchedAt: date >= 0 ? r[date] : undefined });
        }
        if (toWatch) plan.found.watchlist += n;
        else plan.found.films += n;
        plan.files.push(`${name}: ${n} ${toWatch ? "films to watch" : "watched films"}`);
        continue;
      }
    }
    plan.files.push(`${name}: not used`);
  }

  for (const [showName, eps] of byShow) {
    plan.items.push({ type: "episodes", show: showName, episodes: [...eps.values()] });
    plan.found.episodes += eps.size;
  }
  plan.found.series = byShow.size;
  for (const showName of followed) {
    if (byShow.has(showName)) continue;
    plan.items.push({ type: "watchlist", title: showName, kind: "tv" });
    plan.found.watchlist++;
  }
  return plan;
}
