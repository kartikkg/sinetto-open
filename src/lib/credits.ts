import { after } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { getEntertainmentProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/errors";
import { inBatches } from "@/lib/title-match";
import type { CastMember, CrewMember } from "@/types";

/**
 * Who made and who's in the titles people watch, for the stats on
 * directors and actors. Stored when a title is first saved; titles saved
 * before this existed are filled in when someone looks at their stats: a few
 * while the page renders, so a first visit isn't empty, and the rest in the
 * background once it's sent. Only the top-billed cast is kept: extras don't
 * make a favourite actor.
 */

const TOP_BILLED = 10;
/** Titles fetched while the stats page waits. */
const BACKFILL_NOW = 12;
/** Titles fetched in the background after it's sent. */
const BACKFILL_LATER = 400;
/** People whose background fill is running, so visits don't start another. */
const filling = new Set<string>();

/**
 * Saves run one at a time. SQLite has one connection here, and a transaction
 * holds it: several at once queue up past Prisma's wait and fail, and hold up
 * everyone else's requests meanwhile. Fetching from TMDB still runs in parallel.
 */
let saving: Promise<unknown> = Promise.resolve();
function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const run = saving.then(task, task);
  saving = run.catch(() => {});
  return run;
}

type Credits = { cast: CastMember[]; makers: CrewMember[] };

async function personIds(tx: Prisma.TransactionClient, people: Array<{ id: number; name: string; profilePath?: string | null }>) {
  const externalIds = [...new Set(people.map((p) => String(p.id)))];
  const existing = await tx.person.findMany({ where: { externalId: { in: externalIds }, externalSource: "tmdb" }, select: { id: true, externalId: true } });
  const known = new Map(existing.map((p) => [p.externalId, p.id]));
  const missing = externalIds.filter((id) => !known.has(id));
  if (missing.length) {
    const byId = new Map(people.map((p) => [String(p.id), p]));
    await tx.person.createMany({ data: missing.map((id) => ({ externalId: id, name: byId.get(id)!.name, profilePath: byId.get(id)!.profilePath ?? null })) });
    for (const p of await tx.person.findMany({ where: { externalId: { in: missing }, externalSource: "tmdb" }, select: { id: true, externalId: true } })) known.set(p.externalId, p.id);
  }
  return known;
}

/** Replaces a title's stored credits: its top-billed cast, and its directors (films) or creators (series). */
export async function storeCredits(kind: "movie" | "tv", titleId: string, { cast, makers }: Credits) {
  const actors = [...new Map(cast.filter((c) => (c.order ?? 0) < TOP_BILLED).map((c) => [c.id, c])).values()].slice(0, TOP_BILLED);
  const job = kind === "movie" ? "Director" : "Creator";
  const heads = [...new Map(makers.filter((m) => m.job === job).map((m) => [m.id, m])).values()];

  await inTurn(() => prisma.$transaction(async (tx) => {
    const ids = await personIds(tx, [...actors, ...heads]);
    const rows = [
      ...actors.map((a, i) => ({ personId: ids.get(String(a.id))!, character: a.character ?? null, order: a.order ?? i, department: "Acting", job: "Actor" })),
      ...heads.map((h) => ({ personId: ids.get(String(h.id))!, character: null, order: null, department: kind === "movie" ? "Directing" : "Creating", job })),
    ];
    if (kind === "movie") {
      await tx.movieCast.deleteMany({ where: { movieId: titleId } });
      if (rows.length) await tx.movieCast.createMany({ data: rows.map((r) => ({ ...r, movieId: titleId })) });
      await tx.movie.update({ where: { id: titleId }, data: { creditsSyncedAt: new Date() } });
    } else {
      await tx.showCast.deleteMany({ where: { showId: titleId } });
      if (rows.length) await tx.showCast.createMany({ data: rows.map((r) => ({ ...r, showId: titleId })) });
      await tx.tVShow.update({ where: { id: titleId }, data: { creditsSyncedAt: new Date() } });
    }
  }));
}

/** Credits must never fail the action that saved the title. */
export function storeCreditsQuietly(kind: "movie" | "tv", titleId: string, credits: Credits) {
  return storeCredits(kind, titleId, credits).catch((err) => console.error(`Storing credits for ${kind} ${titleId} failed`, err));
}

const watchedFilms = (userId: string) => ({ userMovies: { some: { userId, status: "COMPLETED" } } });
const watchedSeries = (userId: string) => ({ episodeProgress: { some: { userId, watched: true } } });

/** Fetches credits for up to `limit` of the person's watched titles that don't have them yet. */
export async function backfillCredits(userId: string, limit: number): Promise<void> {
  const provider = getEntertainmentProvider();
  const [films, series] = await Promise.all([
    prisma.movie.findMany({ where: { creditsSyncedAt: null, ...watchedFilms(userId) }, select: { id: true, externalId: true }, take: limit }),
    prisma.tVShow.findMany({ where: { creditsSyncedAt: null, ...watchedSeries(userId) }, select: { id: true, externalId: true }, take: limit }),
  ]);
  // A title TMDB no longer has is stored with no credits, so it isn't fetched again on every visit.
  const gone = (err: unknown) => err instanceof ProviderError && err.status === 404;
  const jobs = [
    ...series.map((s) => async () => {
      const d = await provider.getShow(s.externalId).catch((err) => (gone(err) ? { cast: [], creators: [] } : Promise.reject(err)));
      await storeCredits("tv", s.id, { cast: d.cast, makers: d.creators });
    }),
    ...films.map((f) => async () => {
      const d = await provider.getMovie(f.externalId).catch((err) => (gone(err) ? { cast: [], crew: [] } : Promise.reject(err)));
      await storeCredits("movie", f.id, { cast: d.cast, makers: d.crew });
    }),
  ].slice(0, limit);
  await inBatches(jobs, 4, (job) => job().catch((err) => console.error("Credits backfill failed for one title", err)));
}

async function missingCredits(userId: string): Promise<number> {
  const [films, series] = await Promise.all([
    prisma.movie.count({ where: { creditsSyncedAt: null, ...watchedFilms(userId) } }),
    prisma.tVShow.count({ where: { creditsSyncedAt: null, ...watchedSeries(userId) } }),
  ]);
  return films + series;
}

export interface PersonStat {
  id: string; // TMDB person id
  name: string;
  profilePath: string | null;
  count: number;
}

export interface PeopleInsights {
  directors: PersonStat[];
  actors: PersonStat[];
  /** Watched titles whose credits aren't in yet. */
  pending: number;
}

/**
 * The directors whose films someone has watched most, and the actors they've
 * seen in the most titles (films and series together).
 */
export async function getPeopleInsights(userId: string, limit = 6): Promise<PeopleInsights> {
  if (!filling.has(userId)) await backfillCredits(userId, BACKFILL_NOW);
  const pending = await missingCredits(userId);
  if (pending > 0 && !filling.has(userId)) {
    filling.add(userId);
    after(() => backfillCredits(userId, BACKFILL_LATER).finally(() => filling.delete(userId)));
  }
  const [directors, filmActors, seriesActors] = await Promise.all([
    prisma.movieCast.groupBy({ by: ["personId"], where: { job: "Director", movie: watchedFilms(userId) }, _count: { _all: true } }),
    prisma.movieCast.groupBy({ by: ["personId"], where: { job: "Actor", movie: watchedFilms(userId) }, _count: { _all: true } }),
    prisma.showCast.groupBy({ by: ["personId"], where: { job: "Actor", show: watchedSeries(userId) }, _count: { _all: true } }),
  ]);

  const top = (counts: Map<string, number>) =>
    [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit);
  const directorTop = top(new Map(directors.map((d) => [d.personId, d._count._all])));
  const actorCounts = new Map<string, number>();
  for (const a of [...filmActors, ...seriesActors]) actorCounts.set(a.personId, (actorCounts.get(a.personId) ?? 0) + a._count._all);
  const actorTop = top(actorCounts);

  const people = await prisma.person.findMany({
    where: { id: { in: [...directorTop, ...actorTop].map(([id]) => id) } },
    select: { id: true, externalId: true, name: true, profilePath: true },
  });
  const byId = new Map(people.map((p) => [p.id, p]));
  const stats = (list: Array<[string, number]>): PersonStat[] =>
    list.flatMap(([id, count]) => {
      const p = byId.get(id);
      return p ? [{ id: p.externalId, name: p.name, profilePath: p.profilePath, count }] : [];
    });
  return { directors: stats(directorTop), actors: stats(actorTop), pending };
}
