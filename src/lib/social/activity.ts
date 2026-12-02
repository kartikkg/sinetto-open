import { prisma } from "@/lib/db/client";

export type ActivityType =
  | "WATCHED_MOVIE"
  | "WATCHED_EPISODES"
  | "RATED"
  | "REVIEWED"
  | "CREATED_LIST"
  | "ADDED_TO_LIST"
  | "LIKED_LIST"
  | "LIKED_REVIEW"
  | "FOLLOWED";

/** Bursts (a season marked, ten titles added) within this window become one entry. */
const COALESCE_MS = 6 * 60 * 60 * 1000;

/**
 * Activity feeds profiles and the feed. Recording never fails the action it
 * describes: a lost feed entry is better than a failed "mark watched".
 * Only people with a username have public activity, so nothing is recorded
 * for anyone else.
 */
async function hasProfile(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { username: true } });
  return !!user?.username;
}

async function safely(label: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    console.error(`Recording activity (${label}) failed`, err);
  }
}

/** A film marked watched, or unmarked (which removes the entry). */
export function movieWatched(actorId: string, movieId: string, watched: boolean) {
  return safely("movie", async () => {
    if (!watched) {
      await prisma.activity.deleteMany({ where: { actorId, type: "WATCHED_MOVIE", movieId } });
      return;
    }
    if (!(await hasProfile(actorId))) return;
    const existing = await prisma.activity.findFirst({ where: { actorId, type: "WATCHED_MOVIE", movieId }, select: { id: true } });
    if (!existing) await prisma.activity.create({ data: { actorId, type: "WATCHED_MOVIE", movieId } });
  });
}

/**
 * Episodes of one show marked (or unmarked). Marking within a few hours of the
 * last entry for the same show adds to it ("watched 10 episodes"), and
 * unmarking takes them back off.
 */
export function episodesWatched(actorId: string, showId: string, episodes: Array<{ seasonNumber: number; episodeNumber: number }>, watched: boolean) {
  return safely("episodes", async () => {
    if (episodes.length === 0) return;
    const recent = await prisma.activity.findFirst({
      where: { actorId, type: "WATCHED_EPISODES", showId, createdAt: { gte: new Date(Date.now() - COALESCE_MS) } },
      orderBy: { createdAt: "desc" },
    });
    const previous = recent?.data ? (JSON.parse(recent.data) as { count: number }) : { count: 0 };

    if (!watched) {
      if (!recent) return;
      const count = previous.count - episodes.length;
      if (count <= 0) await prisma.activity.delete({ where: { id: recent.id } });
      else await prisma.activity.update({ where: { id: recent.id }, data: { data: JSON.stringify({ ...previous, count }) } });
      return;
    }

    if (!(await hasProfile(actorId))) return;
    const last = [...episodes].sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber).at(-1)!;
    const data = JSON.stringify({ count: previous.count + episodes.length, season: last.seasonNumber, episode: last.episodeNumber });
    if (recent) await prisma.activity.update({ where: { id: recent.id }, data: { data, createdAt: new Date() } });
    else await prisma.activity.create({ data: { actorId, type: "WATCHED_EPISODES", showId, data } });
  });
}

/** A rating set (moves the entry to now) or cleared (removes it). */
export function rated(actorId: string, title: { movieId?: string; showId?: string }, value: number | null) {
  return safely("rating", async () => {
    const where = { actorId, type: "RATED", ...(title.movieId ? { movieId: title.movieId } : { showId: title.showId }) };
    if (value === null) {
      await prisma.activity.deleteMany({ where });
      return;
    }
    if (!(await hasProfile(actorId))) return;
    const existing = await prisma.activity.findFirst({ where, select: { id: true } });
    const data = JSON.stringify({ value });
    if (existing) await prisma.activity.update({ where: { id: existing.id }, data: { data, createdAt: new Date() } });
    else await prisma.activity.create({ data: { ...where, data } });
  });
}

export function reviewed(actorId: string, review: { id: string; movieId: string | null; showId: string | null }) {
  return safely("review", async () => {
    const existing = await prisma.activity.findFirst({ where: { actorId, type: "REVIEWED", reviewId: review.id }, select: { id: true } });
    if (existing) return;
    await prisma.activity.create({
      data: { actorId, type: "REVIEWED", reviewId: review.id, movieId: review.movieId, showId: review.showId },
    });
  });
}

export function listCreated(actorId: string, listId: string) {
  return safely("list", () => prisma.activity.create({ data: { actorId, type: "CREATED_LIST", listId } }));
}

/** Titles added to a list; a burst of additions to the same list is one entry. */
export function addedToList(actorId: string, listId: string, title: { movieId?: string; showId?: string }) {
  return safely("list item", async () => {
    const recent = await prisma.activity.findFirst({
      where: { actorId, listId, type: { in: ["ADDED_TO_LIST", "CREATED_LIST"] }, createdAt: { gte: new Date(Date.now() - COALESCE_MS) } },
      orderBy: { createdAt: "desc" },
    });
    // Filling a list just made is part of making it.
    if (recent?.type === "CREATED_LIST") return;
    const count = (recent?.data ? (JSON.parse(recent.data) as { count: number }).count : 0) + 1;
    const data = JSON.stringify({ count });
    if (recent) {
      await prisma.activity.update({
        where: { id: recent.id },
        data: { data, movieId: title.movieId ?? null, showId: title.showId ?? null, createdAt: new Date() },
      });
    } else {
      await prisma.activity.create({ data: { actorId, type: "ADDED_TO_LIST", listId, data, movieId: title.movieId, showId: title.showId } });
    }
  });
}

/** Likes and follows: present while the like or follow exists. */
export function toggled(actorId: string, type: "LIKED_LIST" | "LIKED_REVIEW" | "FOLLOWED", target: { listId?: string; reviewId?: string; targetUserId?: string }, on: boolean) {
  return safely(type, async () => {
    const where = { actorId, type, ...target };
    if (!on) {
      await prisma.activity.deleteMany({ where });
      return;
    }
    const existing = await prisma.activity.findFirst({ where, select: { id: true } });
    if (!existing) await prisma.activity.create({ data: where });
  });
}
