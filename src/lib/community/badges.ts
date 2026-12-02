import { prisma } from "@/lib/db/client";
import { disabledTypes } from "@/lib/notifications";

/**
 * Badges: milestones (films watched, reviews written…) and finished
 * challenges ("challenge:<slug>"). They're worked out from what someone has
 * done, when they look at their profile, the challenges or their home, and
 * after they log or post, so nothing has to be counted as it happens.
 */

export interface BadgeInfo {
  key: string;
  emoji: string;
  title: string;
  description: string;
}

interface Counts {
  films: number;
  episodes: number;
  reviews: number;
  clubs: number;
  posts: number;
}

const MILESTONES: Array<BadgeInfo & { earned: (c: Counts) => boolean }> = [
  { key: "first-post", emoji: "💬", title: "First post", description: "Said something to the community", earned: (c) => c.posts >= 1 },
  { key: "films-10", emoji: "🎬", title: "10 films", description: "Watched 10 films", earned: (c) => c.films >= 10 },
  { key: "films-100", emoji: "🎞️", title: "100 films", description: "Watched 100 films", earned: (c) => c.films >= 100 },
  { key: "films-500", emoji: "🏛️", title: "500 films", description: "Watched 500 films", earned: (c) => c.films >= 500 },
  { key: "episodes-100", emoji: "📺", title: "100 episodes", description: "Watched 100 episodes", earned: (c) => c.episodes >= 100 },
  { key: "episodes-1000", emoji: "🛋️", title: "1,000 episodes", description: "Watched 1,000 episodes", earned: (c) => c.episodes >= 1000 },
  { key: "reviews-10", emoji: "✍️", title: "Critic", description: "Wrote 10 reviews", earned: (c) => c.reviews >= 10 },
  { key: "club-founder", emoji: "🎪", title: "Founder", description: "Started a club", earned: (c) => c.clubs >= 1 },
];

const BY_KEY = new Map(MILESTONES.map((m) => [m.key, m]));

/** What a badge is, for showing it. Challenge badges take the challenge's title. */
export function badgeInfo(key: string, challengeTitle?: string | null): BadgeInfo | null {
  const milestone = BY_KEY.get(key);
  if (milestone) return { key, emoji: milestone.emoji, title: milestone.title, description: milestone.description };
  if (key.startsWith("challenge:")) return { key, emoji: "🏆", title: challengeTitle ?? "Challenge", description: `Finished “${challengeTitle ?? "a challenge"}”` };
  return null;
}

/** Someone's badges, newest first, ready to show. */
export async function badgesOf(userId: string): Promise<Array<BadgeInfo & { awardedAt: string }>> {
  const rows = await prisma.badge.findMany({ where: { userId }, orderBy: { awardedAt: "desc" } });
  const slugs = rows.filter((b) => b.key.startsWith("challenge:")).map((b) => b.key.slice("challenge:".length));
  const titles = new Map(
    slugs.length ? (await prisma.challenge.findMany({ where: { slug: { in: slugs } }, select: { slug: true, title: true } })).map((c) => [c.slug, c.title]) : []
  );
  return rows.flatMap((b) => {
    const info = badgeInfo(b.key, titles.get(b.key.slice("challenge:".length)));
    return info ? [{ ...info, awardedAt: b.awardedAt.toISOString() }] : [];
  });
}

/** Gives a badge (once) and says so, unless they've switched those notices off. */
export async function award(userId: string, key: string, info: BadgeInfo, linkUrl: string) {
  const created = await prisma.badge
    .create({ data: { userId, key } })
    .then(() => true)
    .catch(() => false);
  if (!created) return false;
  if (!(await disabledTypes(userId)).has("BADGE")) {
    await prisma.notification.create({
      data: { userId, type: "BADGE", title: `New badge: ${info.emoji} ${info.title}`, body: info.description, linkUrl },
    });
  }
  return true;
}

/** Awards the milestones someone has reached and doesn't have yet. */
export async function refreshMilestones(userId: string) {
  const [held, films, episodes, reviews, clubs, posts, user] = await Promise.all([
    prisma.badge.findMany({ where: { userId }, select: { key: true } }),
    prisma.userMovie.count({ where: { userId, status: "COMPLETED" } }),
    prisma.episodeProgress.count({ where: { userId, watched: true } }),
    prisma.review.count({ where: { userId } }),
    prisma.club.count({ where: { createdById: userId } }),
    prisma.post.count({ where: { authorId: userId, deletedAt: null, removedAt: null } }),
    prisma.user.findUnique({ where: { id: userId }, select: { username: true } }),
  ]);
  const has = new Set(held.map((b) => b.key));
  const counts = { films, episodes, reviews, clubs, posts };
  const link = user?.username ? `/u/${user.username}` : "/challenges";
  for (const m of MILESTONES) {
    if (!has.has(m.key) && m.earned(counts)) await award(userId, m.key, m, link);
  }
}
