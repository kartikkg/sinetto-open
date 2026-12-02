import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { LIST_COVER_ITEMS } from "./lists";
import { getBlockedIds, type Viewer } from "./viewer";

const PERSON = { select: { id: true, username: true, name: true, image: true } } as const;
const MOVIE = { select: { externalId: true, title: true, posterPath: true, releaseDate: true } } as const;
const SHOW = { select: { externalId: true, name: true, posterPath: true, firstAirDate: true } } as const;

export const ACTIVITY_INCLUDE = {
  actor: PERSON,
  targetUser: PERSON,
  movie: MOVIE,
  show: SHOW,
  list: {
    select: {
      id: true,
      title: true,
      visibility: true,
      owner: PERSON,
      items: LIST_COVER_ITEMS,
      _count: { select: { items: true } },
    },
  },
  review: {
    select: {
      id: true,
      content: true,
      containsSpoilers: true,
      user: PERSON,
      movie: MOVIE,
      show: SHOW,
      _count: { select: { likes: true, comments: true } },
    },
  },
} satisfies Prisma.ActivityInclude;

export type FeedActivity = Prisma.ActivityGetPayload<{ include: typeof ACTIVITY_INCLUDE }>;

export const PAGE_SIZE = 30;

/**
 * The feed of several people is read in windows of this many days. Without a
 * bound, SQLite reads every entry those people ever made and sorts them to
 * find the newest 30, so the feed would slow down as history builds up. Paging
 * past a window moves to the next older one, so nothing is out of reach. A
 * profile (one person) needs no window: its index is already in date order.
 */
const WINDOW_DAYS = 90;
/** Windows read per page at most, when activity is sparse. */
const MAX_WINDOWS = 6;
const DAY = 86_400_000;

/** Cursors are "<createdAt ms>.<id>" of the last item shown. */
function parseCursor(cursor?: string | null): { at: Date; id: string } | null {
  const match = cursor?.match(/^(\d{1,15})\.([\w-]{0,40})$/);
  return match ? { at: new Date(Number(match[1])), id: match[2] } : null;
}
const cursorOf = (a: { createdAt: Date; id: string }) => `${a.createdAt.getTime()}.${a.id}`;

/**
 * Activity the viewer may see. Watching and rating follow the actor's
 * activity setting; list events need the list to be public; review and
 * follow events need the other person to be visible. Suspended people and
 * anyone across a block drop out entirely. People always see all of their own.
 */
function visibleWhere(viewer: Viewer | null, blocked: string[], ownActorId?: string): Prisma.ActivityWhereInput {
  if (ownActorId && viewer?.id === ownActorId) return {};
  const visiblePerson = { username: { not: null }, suspendedAt: null, id: { notIn: blocked } };
  return {
    actor: visiblePerson,
    OR: [
      { type: { in: ["WATCHED_MOVIE", "WATCHED_EPISODES", "RATED"] }, actor: { activityPublic: true } },
      { type: { in: ["CREATED_LIST", "ADDED_TO_LIST", "LIKED_LIST"] }, list: { visibility: "PUBLIC", owner: visiblePerson } },
      { type: { in: ["REVIEWED", "LIKED_REVIEW"] }, review: { user: visiblePerson } },
      { type: "FOLLOWED", targetUser: visiblePerson },
    ],
  };
}

/** People the viewer follows who they can still see. */
export async function followingIds(viewerId: string): Promise<string[]> {
  const blocked = await getBlockedIds(viewerId);
  const rows = await prisma.follow.findMany({
    where: { followerId: viewerId, following: { suspendedAt: null, username: { not: null } } },
    select: { followingId: true },
  });
  return rows.map((r) => r.followingId).filter((id) => !blocked.has(id));
}

/**
 * A page of activity by `actorIds`, newest first, and the cursor for the next
 * page. Pass "everyone" for the whole community: with no actor filter the
 * createdAt index already gives newest-first, so that needs no windowing
 * either.
 */
export async function loadActivity(viewer: Viewer | null, actorIds: string[] | "everyone", cursor?: string | null) {
  const everyone = actorIds === "everyone";
  if (!everyone && actorIds.length === 0) return { items: [] as FeedActivity[], next: null };
  const blocked = viewer ? [...(await getBlockedIds(viewer.id))] : [];
  const single = !everyone && actorIds.length === 1 ? actorIds[0] : undefined;
  const visible = visibleWhere(viewer, blocked, single);
  const actor: Prisma.ActivityWhereInput = everyone ? {} : { actorId: { in: actorIds as string[] } };
  const before = parseCursor(cursor);

  // Everything strictly older than the last item shown (ties broken by id).
  let upper: Prisma.ActivityWhereInput = before
    ? { OR: [{ createdAt: { lt: before.at } }, { createdAt: before.at, id: { lt: before.id } }] }
    : {};
  let windowEnd = before?.at ?? new Date();
  const rows: FeedActivity[] = [];

  const windowed = !single && !everyone;

  for (let w = 0; w < (windowed ? MAX_WINDOWS : 1) && rows.length <= PAGE_SIZE; w++) {
    const windowStart = new Date(windowEnd.getTime() - WINDOW_DAYS * DAY);
    const range: Prisma.ActivityWhereInput = windowed ? { createdAt: { gte: windowStart } } : {};
    rows.push(
      ...(await prisma.activity.findMany({
        where: { ...actor, AND: [range, upper, visible] },
        include: ACTIVITY_INCLUDE,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: PAGE_SIZE + 1 - rows.length,
      }))
    );
    if (!windowed || rows.length > PAGE_SIZE) break;

    // Skip straight to the newest older entry rather than stepping through empty months.
    const older = await prisma.activity.findFirst({
      where: { ...actor, createdAt: { lt: windowStart }, AND: [visible] },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (!older) break;
    windowEnd = new Date(older.createdAt.getTime() + 1);
    upper = { createdAt: { lt: windowStart } };
  }

  const items = rows.slice(0, PAGE_SIZE);
  return { items, next: rows.length > PAGE_SIZE ? cursorOf(items[items.length - 1]) : null };
}
