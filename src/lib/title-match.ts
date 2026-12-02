import { getEntertainmentProvider } from "@/lib/providers";

/**
 * Matching free-text titles ("Heat (1995)", "tv: The Office") to TMDB, for
 * pasting titles into a list and for imports from other apps. Searches are
 * cached by the provider layer, so repeated names cost nothing.
 */

export interface TitleQuery {
  title: string;
  year?: number;
  /** When known: imports say which it is; pasted lines can say "tv:" or "film:". */
  kind?: "movie" | "tv";
}

export interface TitleMatch {
  kind: "movie" | "tv";
  id: string;
  name: string;
  year?: number;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "");

/**
 * One pasted line: "Title", "Title (2010)", "Title [2010]" or "Title, 2010",
 * optionally prefixed "tv:" or "film:" and list markers ("1.", "-", "•").
 * A bare number at the end stays part of the title ("Blade Runner 2049").
 */
export function parseTitleLine(raw: string): TitleQuery | null {
  let line = raw.trim().replace(/^(?:[-*•]|\d{1,3}[.)])\s+/, "").trim();
  if (!line) return null;
  let kind: TitleQuery["kind"];
  const prefix = line.match(/^(tv|series|show|film|movie)\s*:\s*/i);
  if (prefix) {
    kind = /^(tv|series|show)$/i.test(prefix[1]) ? "tv" : "movie";
    line = line.slice(prefix[0].length);
  }
  const withYear = line.match(/^(.*?)\s*(?:\(\s*((?:18|19|20)\d{2})\s*\)|\[\s*((?:18|19|20)\d{2})\s*\]|[,–-]\s*((?:18|19|20)\d{2}))$/);
  const year = withYear && (withYear[2] ?? withYear[3] ?? withYear[4]);
  if (withYear && year && withYear[1].trim()) return { title: withYear[1].trim(), year: Number(year), kind };
  return { title: line, kind };
}

const yearOf = (date: string | null | undefined) => (date && /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : undefined);

/**
 * The best TMDB match, or null. An exact title with the right year is a sure
 * match; otherwise TMDB's own ranking decides among near-misses, and a
 * given year that matches nothing counts against a result.
 */
export async function matchTitle(q: TitleQuery): Promise<TitleMatch | null> {
  if (!q.title.trim()) return null;
  const results = await getEntertainmentProvider().search(q.title);
  const candidates: Array<TitleMatch & { rank: number }> = [
    ...(q.kind !== "tv" ? results.movies.map((m, i) => ({ kind: "movie" as const, id: String(m.id), name: m.title, year: yearOf(m.releaseDate), rank: i })) : []),
    ...(q.kind !== "movie" ? results.shows.map((s, i) => ({ kind: "tv" as const, id: String(s.id), name: s.name, year: yearOf(s.firstAirDate), rank: i + 0.5 })) : []),
  ];
  if (candidates.length === 0) return null;

  const wanted = norm(q.title);
  const scored = candidates.map((c) => {
    let score = 0;
    if (norm(c.name) === wanted) score += 3;
    if (q.year && c.year) score += c.year === q.year ? 2 : Math.abs(c.year - q.year) === 1 ? 1 : -2;
    return { c, score: score - c.rank * 0.1 };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  // A year that matches nothing, and no exact name: better to report it than guess wrong.
  if (q.year && best.c.year !== q.year && Math.abs((best.c.year ?? 0) - q.year) > 1 && norm(best.c.name) !== wanted) return null;
  return { kind: best.c.kind, id: best.c.id, name: best.c.name, year: best.c.year };
}

/** Runs `fn` over `items`, at most `limit` at a time, keeping order. */
export async function inBatches<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    })
  );
  return out;
}
