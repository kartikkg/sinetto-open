import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { HttpError } from "@/lib/api/http";
import { award, badgeInfo, refreshMilestones } from "./badges";

/**
 * Watch challenges: goals for a stretch of the calendar that anyone can join.
 * Progress is counted from what people already record (watched films and
 * episodes, rewatches, reviews) within the challenge's dates, so
 * joining late still counts what came before. Finishing earns a badge.
 */

export type ChallengeKind = "FILMS" | "EPISODES" | "GENRE_FILMS" | "REVIEWS";

interface Template {
  slug: string;
  title: string;
  description: string;
  kind: ChallengeKind;
  target: number;
  genre?: string;
  startsOn: string;
  endsOn: string;
}

/** This year's challenges (they're created the first time they're needed each year). */
function templates(year: number): Template[] {
  const all = { startsOn: `${year}-01-01`, endsOn: `${year}-12-31` };
  return [
    { slug: `films-${year}`, title: `52 films in ${year}`, description: "A film a week, all year. Every film you watch counts, rewatches too.", kind: "FILMS", target: 52, ...all },
    { slug: `episodes-${year}`, title: `500 episodes in ${year}`, description: "Series count too. Every episode you mark watched this year adds one.", kind: "EPISODES", target: 500, ...all },
    { slug: `critic-${year}`, title: `A critic's year`, description: `Write 25 reviews in ${year}.`, kind: "REVIEWS", target: 25, ...all },
    { slug: `docs-${year}`, title: `True stories`, description: `Watch 10 documentaries in ${year}.`, kind: "GENRE_FILMS", genre: "Documentary", target: 10, ...all },
    { slug: `animation-${year}`, title: `Drawn to it`, description: `Watch 12 animated films in ${year}, one a month.`, kind: "GENRE_FILMS", genre: "Animation", target: 12, ...all },
    {
      slug: `horror-october-${year}`,
      title: `13 horror films this October`,
      description: `Spooky season, ${year}: thirteen horror films between the 1st and the 31st of October.`,
      kind: "GENRE_FILMS",
      genre: "Horror",
      target: 13,
      startsOn: `${year}-10-01`,
      endsOn: `${year}-10-31`,
    },
  ];
}

let ensuredFor = 0;
export async function ensureChallenges() {
  const year = new Date().getUTCFullYear();
  if (ensuredFor === year) return;
  for (const t of templates(year)) {
    await prisma.challenge.upsert({ where: { slug: t.slug }, create: { ...t, genre: t.genre ?? null }, update: {} });
  }
  ensuredFor = year;
}

const today = () => new Date().toISOString().slice(0, 10);

type ChallengeRow = { slug: string; kind: string; target: number; genre: string | null; startsOn: string; endsOn: string };

/** How far someone has got with a challenge. */
export async function progressOf(userId: string, c: ChallengeRow): Promise<number> {
  const watchedAt = { gte: new Date(`${c.startsOn}T00:00:00Z`), lte: new Date(`${c.endsOn}T23:59:59.999Z`) };
  const genre: Prisma.MovieWhereInput | undefined = c.genre ? { genres: { some: { genre: { name: c.genre } } } } : undefined;
  switch (c.kind as ChallengeKind) {
    case "FILMS":
    case "GENRE_FILMS": {
      const movie = c.kind === "GENRE_FILMS" ? { movie: genre } : {};
      const [first, again] = await Promise.all([
        prisma.watchHistory.count({ where: { userId, movieId: { not: null }, watchedAt, ...movie } }),
        prisma.rewatch.count({ where: { userId, movieId: { not: null }, watchedAt, ...movie } }),
      ]);
      return first + again;
    }
    case "EPISODES":
      return prisma.watchHistory.count({ where: { userId, episodeId: { not: null }, watchedAt } });
    case "REVIEWS":
      return prisma.review.count({ where: { userId, createdAt: watchedAt } });
    default:
      return 0;
  }
}

export interface ChallengeView {
  slug: string;
  title: string;
  description: string;
  target: number;
  startsOn: string;
  endsOn: string;
  /** "upcoming" | "on" | "over" */
  state: "upcoming" | "on" | "over";
  people: number;
  joined: boolean;
  progress: number | null;
  completedAt: string | null;
}

/**
 * Marks challenges finished (with their badges) and awards milestones. The home
 * page runs it at most once a minute per person; `force` (your profile, the
 * challenges page, after a log) always runs it.
 */
const lastRefresh = new Map<string, number>();
export async function refreshAchievements(userId: string, { force = false } = {}) {
  const now = Date.now();
  if (!force && now - (lastRefresh.get(userId) ?? 0) < 60_000) return;
  lastRefresh.set(userId, now);
  try {
    const open = await prisma.challengeEntry.findMany({
      where: { userId, completedAt: null, challenge: { startsOn: { lte: today() } } },
      include: { challenge: true },
    });
    for (const e of open) {
      const done = (await progressOf(userId, e.challenge)) >= e.challenge.target;
      if (!done) continue;
      await prisma.challengeEntry.update({ where: { challengeId_userId: { challengeId: e.challengeId, userId } }, data: { completedAt: new Date() } });
      await award(userId, `challenge:${e.challenge.slug}`, badgeInfo(`challenge:${e.challenge.slug}`, e.challenge.title)!, "/challenges");
    }
    await refreshMilestones(userId);
  } catch (err) {
    console.error("Refreshing badges failed", err);
  }
}

/** The challenges running now and coming up (and any the viewer finished), with the viewer's progress. */
export async function loadChallenges(viewerId: string | null): Promise<ChallengeView[]> {
  await ensureChallenges();
  const day = today();
  const rows = await prisma.challenge.findMany({
    where: viewerId ? { OR: [{ endsOn: { gte: day } }, { entries: { some: { userId: viewerId } } }] } : { endsOn: { gte: day } },
    orderBy: [{ endsOn: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { entries: true } }, entries: viewerId ? { where: { userId: viewerId } } : false },
  });
  const views: ChallengeView[] = [];
  for (const c of rows) {
    const entry = viewerId ? (c.entries as Array<{ completedAt: Date | null }> | undefined)?.[0] : undefined;
    const state = c.startsOn > day ? "upcoming" : c.endsOn < day ? "over" : "on";
    views.push({
      slug: c.slug,
      title: c.title,
      description: c.description,
      target: c.target,
      startsOn: c.startsOn,
      endsOn: c.endsOn,
      state,
      people: c._count.entries,
      joined: !!entry,
      progress: entry && viewerId && state !== "upcoming" ? Math.min(c.target, await progressOf(viewerId, c)) : entry ? 0 : null,
      completedAt: entry?.completedAt?.toISOString() ?? null,
    });
  }
  // What you're doing first, then what's on, then what's coming.
  const rank = (v: ChallengeView) => (v.joined && !v.completedAt && v.state === "on" ? 0 : v.state === "on" ? 1 : v.state === "upcoming" ? 2 : 3);
  return views.sort((a, b) => rank(a) - rank(b));
}

export async function joinChallenge(userId: string, slug: string) {
  await ensureChallenges();
  const c = await prisma.challenge.findUnique({ where: { slug } });
  if (!c) throw new HttpError(404, "That challenge doesn't exist");
  if (c.endsOn < today()) throw new HttpError(400, "That challenge is over");
  await prisma.challengeEntry.upsert({ where: { challengeId_userId: { challengeId: c.id, userId } }, create: { challengeId: c.id, userId }, update: {} });
  await refreshAchievements(userId, { force: true });
}

export async function leaveChallenge(userId: string, slug: string) {
  const c = await prisma.challenge.findUnique({ where: { slug }, select: { id: true } });
  if (!c) return;
  // A finished challenge stays finished (and its badge stays).
  await prisma.challengeEntry.deleteMany({ where: { challengeId: c.id, userId, completedAt: null } });
}
