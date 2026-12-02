import { cache } from "react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { getEntertainmentProvider } from "@/lib/providers";
import { toCardItem, toCardSummary, type CardItem, type CardSummary } from "@/lib/card-item";

export type FeedTier = "recommended" | "similar";

export interface FeedItem {
  item: CardSummary;
  tier: FeedTier;
}

export interface FeedBatch {
  items: FeedItem[];
  /** Opaque position for the next batch; null once the feed is exhausted. */
  nextCursor: string | null;
}

export interface RecommendationRow {
  title: string;
  items: CardSummary[];
  /** Where the row came from, so the UI can explain itself. */
  reason: "blended" | "watched" | "watchlist";
  /** Present on the blended row, so it can keep loading as it scrolls. */
  nextCursor?: string | null;
}

interface Seed {
  externalId: string;
  title: string;
  kind: "movie" | "tv";
  reason: "watched" | "watchlist";
  /** Used to order seeds by genuine recency across all sources. */
  at: Date;
}

interface FeedContext {
  seeds: Seed[];
  excluded: Set<string>;
}

export const FEED_START = "recommended.1.0";
export const CURSOR_PATTERN = /^(recommended|similar)\.(\d{1,3})\.(\d{1,4})$/;

/** How much a seed's opinion counts. Finishing episodes beats saving for later. */
const SEED_WEIGHT: Record<Seed["reason"], number> = { watched: 1, watchlist: 0.6 };

/**
 * TMDB recommendations run 25–45 pages deep per title, which is plenty. "Similar"
 * is only a tail for thin histories: it runs to TMDB's 1,000-page cap but is
 * little more than genre-sorted, so relevance falls away quickly.
 */
const SIMILAR_MAX_PAGES = 10;

/** Upper bound on pages merged into one batch, so a request can't fan out forever. */
const MAX_PAGES_PER_BATCH = 8;

function key(kind: "movie" | "tv", id: number | string) {
  return `${kind}:${id}`;
}

/**
 * Everything the user already tracks, as "movie:<id>" / "tv:<id>" keys.
 * Recommending a title that's sitting in their own watchlist — or one they've
 * finished — wastes a slot; the home billboard skips them for the same reason.
 * Cached per request, so both can ask without querying twice.
 */
export const getTrackedTitles = cache(async (userId: string): Promise<Set<string>> => {
  const [progressed, listed, watchedMovies] = await Promise.all([
    prisma.episodeProgress.findMany({
      where: { userId, watched: true },
      distinct: ["showId"],
      select: { show: { select: { externalId: true } } },
    }),
    prisma.watchlistItem.findMany({
      where: { userId },
      select: {
        movie: { select: { externalId: true } },
        show: { select: { externalId: true } },
      },
    }),
    prisma.userMovie.findMany({
      where: { userId },
      select: { movie: { select: { externalId: true } } },
    }),
  ]);

  const excluded = new Set<string>();
  for (const r of progressed) if (r.show) excluded.add(key("tv", r.show.externalId));
  for (const r of listed) {
    if (r.movie) excluded.add(key("movie", r.movie.externalId));
    if (r.show) excluded.add(key("tv", r.show.externalId));
  }
  for (const r of watchedMovies) excluded.add(key("movie", r.movie.externalId));
  return excluded;
});

/**
 * Seeds from the user's own activity, most recently touched first. Shows the
 * user stopped watching aren't seeds: they'd fill "Because you watched" with
 * titles like one they gave up on.
 */
async function getSeeds(userId: string, limit: number): Promise<Seed[]> {
  const [watchedShows, watchedMovies, listed, stopped] = await Promise.all([
    prisma.episodeProgress.findMany({
      where: { userId, watched: true },
      distinct: ["showId"],
      orderBy: { watchedAt: "desc" },
      take: limit,
      select: { watchedAt: true, show: { select: { externalId: true, name: true } } },
    }),
    prisma.userMovie.findMany({
      where: { userId, status: "COMPLETED" },
      orderBy: { updatedAt: "desc" },
      take: limit,
      select: { updatedAt: true, movie: { select: { externalId: true, title: true } } },
    }),
    prisma.watchlistItem.findMany({
      where: { userId },
      orderBy: { addedAt: "desc" },
      take: limit,
      select: {
        addedAt: true,
        movie: { select: { externalId: true, title: true } },
        show: { select: { externalId: true, name: true } },
      },
    }),
    prisma.userShow.findMany({
      where: { userId, status: "DROPPED" },
      select: { show: { select: { externalId: true } } },
    }),
  ]);

  const seeds: Seed[] = [];
  const skip = new Set(stopped.map((s) => s.show.externalId));

  for (const r of watchedShows) {
    if (r.show && !skip.has(r.show.externalId)) {
      seeds.push({
        externalId: r.show.externalId,
        title: r.show.name,
        kind: "tv",
        reason: "watched",
        at: r.watchedAt ?? new Date(0),
      });
    }
  }
  for (const r of watchedMovies) {
    seeds.push({
      externalId: r.movie.externalId,
      title: r.movie.title,
      kind: "movie",
      reason: "watched",
      at: r.updatedAt,
    });
  }
  for (const r of listed) {
    if (r.movie) {
      seeds.push({
        externalId: r.movie.externalId,
        title: r.movie.title,
        kind: "movie",
        reason: "watchlist",
        at: r.addedAt,
      });
    } else if (r.show && !skip.has(r.show.externalId)) {
      seeds.push({
        externalId: r.show.externalId,
        title: r.show.name,
        kind: "tv",
        reason: "watchlist",
        at: r.addedAt,
      });
    }
  }

  // One seed per title; the strongest signal for it wins.
  const best = new Map<string, Seed>();
  for (const s of seeds) {
    const k = key(s.kind, s.externalId);
    const existing = best.get(k);
    if (!existing || SEED_WEIGHT[s.reason] > SEED_WEIGHT[existing.reason]) best.set(k, s);
  }

  // Recency across all three sources, rather than shows always outranking films.
  return [...best.values()].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}

async function loadContext(userId: string): Promise<FeedContext> {
  const [seeds, excluded] = await Promise.all([getSeeds(userId, 6), getTrackedTitles(userId)]);
  return { seeds, excluded };
}

/** One page of one tier for one seed. Failures yield an empty page, not an error. */
async function seedPage(
  seed: Seed,
  tier: FeedTier,
  page: number
): Promise<{ items: CardItem[]; totalPages: number }> {
  const provider = getEntertainmentProvider();
  try {
    if (seed.kind === "movie") {
      const res =
        tier === "recommended"
          ? await provider.getMovieRecommendations(seed.externalId, page)
          : await provider.getSimilarMovies(seed.externalId, page);
      return {
        items: res.results.map((m) => toCardItem({ ...m, mediaType: "movie" })),
        totalPages: res.totalPages,
      };
    }
    const res =
      tier === "recommended"
        ? await provider.getShowRecommendations(seed.externalId, page)
        : await provider.getSimilarShows(seed.externalId, page);
    return {
      items: res.results.map((s) => toCardItem({ ...s, mediaType: "tv" })),
      totalPages: res.totalPages,
    };
  } catch {
    return { items: [], totalPages: 0 };
  }
}

/**
 * The same page from every seed, blended into one ranking. A title suggested
 * by several of the things you watch outranks one suggested by a single title;
 * within that, seed weight and TMDB's own ordering decide.
 */
async function blendedPage(
  ctx: FeedContext,
  tier: FeedTier,
  page: number
): Promise<{ items: CardItem[]; hasNext: boolean }> {
  const pages = await Promise.all(
    ctx.seeds.map(async (seed) => ({ seed, ...(await seedPage(seed, tier, page)) }))
  );

  const scores = new Map<string, { item: CardItem; score: number; sources: number }>();

  for (const { seed, items } of pages) {
    const weight = SEED_WEIGHT[seed.reason];
    items.forEach((item, index) => {
      const k = key(item.mediaType, item.id);
      if (ctx.excluded.has(k)) return;
      // Position matters: TMDB returns its strongest matches first.
      const positional = Math.max(0, 1 - index / 20);
      const entry = scores.get(k) ?? { item, score: 0, sources: 0 };
      entry.score += weight * (1 + positional);
      entry.sources += 1;
      scores.set(k, entry);
    });
  }

  const ranked = [...scores.values()]
    .sort((a, b) => b.sources - a.sources || b.score - a.score || b.item.rating - a.item.rating)
    .map((e) => e.item);

  const pageCap = tier === "similar" ? SIMILAR_MAX_PAGES : Infinity;
  const hasNext = page < pageCap && pages.some((p) => p.totalPages > page);

  return { items: ranked, hasNext };
}

async function batchFromContext(
  ctx: FeedContext,
  cursor: string,
  size: number
): Promise<FeedBatch> {
  if (ctx.seeds.length === 0) return { items: [], nextCursor: null };

  const match = CURSOR_PATTERN.exec(cursor) ?? CURSOR_PATTERN.exec(FEED_START)!;
  let tier = match[1] as FeedTier;
  let page = Math.max(1, Number(match[2]));
  let offset = Number(match[3]);

  // Enforce the cap on the cursor itself, not just when advancing, so a
  // hand-built cursor can't read past the end of the feed.
  if (tier === "similar" && page > SIMILAR_MAX_PAGES) return { items: [], nextCursor: null };

  const out: FeedItem[] = [];
  const inBatch = new Set<string>();

  for (let merged = 0; merged < MAX_PAGES_PER_BATCH; merged++) {
    const { items, hasNext } = await blendedPage(ctx, tier, page);
    const remaining = items.slice(offset);

    for (let i = 0; i < remaining.length; i++) {
      const item = remaining[i];
      const k = key(item.mediaType, item.id);
      if (!inBatch.has(k)) {
        inBatch.add(k);
        out.push({ item: toCardSummary(item), tier });
      }
      if (out.length >= size) {
        const consumed = offset + i + 1;
        // Resume mid-page if this page still has items left.
        if (consumed < items.length) {
          return { items: out, nextCursor: `${tier}.${page}.${consumed}` };
        }
        const next = advance(tier, page, hasNext);
        return { items: out, nextCursor: next };
      }
    }

    // Page fully consumed without filling the batch — move on.
    const next = advance(tier, page, hasNext);
    if (!next) return { items: out, nextCursor: null };
    const parsed = CURSOR_PATTERN.exec(next)!;
    tier = parsed[1] as FeedTier;
    page = Number(parsed[2]);
    offset = 0;
  }

  return { items: out, nextCursor: `${tier}.${page}.${offset}` };
}

/** Next page in this tier, else the start of the next tier, else the end. */
function advance(tier: FeedTier, page: number, hasNext: boolean): string | null {
  if (hasNext) return `${tier}.${page + 1}.0`;
  if (tier === "recommended") return "similar.1.0";
  return null;
}

/** A batch of the signed-in user's feed, starting at `cursor`. */
export async function getFeedBatch(
  userId: string,
  cursor: string = FEED_START,
  size = 24
): Promise<FeedBatch> {
  const ctx = await loadContext(userId);
  return batchFromContext(ctx, cursor, size);
}

/**
 * Personalised rows for the home page.
 *
 * The first row is the start of the blended feed and keeps loading as it
 * scrolls. The rows after it stay per-seed so the reasoning is visible
 * ("Because you watched X").
 */
export async function getPersonalRows(maxSeedRows = 3): Promise<RecommendationRow[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  const tmdbConfigured = Boolean(process.env.TMDB_API_KEY || process.env.TMDB_ACCESS_TOKEN);
  if (!tmdbConfigured) return [];

  try {
    const ctx = await loadContext(session.user.id);
    if (ctx.seeds.length === 0) return [];

    const [blended, perSeed] = await Promise.all([
      batchFromContext(ctx, FEED_START, 20),
      Promise.all(
        ctx.seeds.slice(0, maxSeedRows).map(async (seed) => ({
          seed,
          ...(await seedPage(seed, "recommended", 1)),
        }))
      ),
    ]);

    const rows: RecommendationRow[] = [];

    if (blended.items.length >= 6) {
      rows.push({
        title: "Recommended for you",
        items: blended.items.map((f) => f.item),
        reason: "blended",
        nextCursor: blended.nextCursor,
      });
    }

    for (const { seed, items } of perSeed) {
      const filtered = items
        .filter((i) => !ctx.excluded.has(key(i.mediaType, i.id)))
        .slice(0, 14)
        .map(toCardSummary);
      if (filtered.length === 0) continue;
      rows.push({
        title:
          seed.reason === "watched"
            ? `Because you watched ${seed.title}`
            : `More like ${seed.title}`,
        items: filtered,
        reason: seed.reason,
      });
    }

    return rows;
  } catch {
    return [];
  }
}
