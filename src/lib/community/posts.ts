import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { followingIds, loadActivity, type FeedActivity } from "@/lib/social/feed";
import { coverPosters, LIST_COVER_ITEMS, titleRefSchema } from "@/lib/social/lists";
import { yearOf } from "@/lib/social/titles";
import { getBlockedIds, type Viewer } from "@/lib/social/viewer";

/**
 * Posts: what members say, in the timeline, in threads, on title pages and in
 * clubs. Everything that reads posts goes through `visiblePostWhere`, so a
 * suspended author, a block (either way) or a moderator's removal hides a post
 * everywhere at once. A post its author deleted stays as an empty placeholder
 * inside its thread, so the replies under it still make sense.
 */

export const POST_MAX = 1000;
export const PAGE_SIZE = 25;

export const postInputSchema = z
  .object({
    body: z.string().trim().max(POST_MAX, `Keep it to ${POST_MAX} characters`),
    spoiler: z.boolean().optional(),
    title: titleRefSchema.optional(),
    /** With a series title: the episode it's about. */
    season: z.number().int().min(0).max(500).optional(),
    episode: z.number().int().min(1).max(5000).optional(),
    listId: z.string().min(1).max(40).optional(),
    clubId: z.string().min(1).max(40).optional(),
    parentId: z.string().min(1).max(40).optional(),
    quoteOfId: z.string().min(1).max(40).optional(),
  })
  .refine((p) => p.body.length > 0 || !!p.quoteOfId || !!p.listId || !!p.title, { message: "Write something first" })
  .refine((p) => p.episode === undefined || (p.title?.kind === "tv" && p.season !== undefined), { message: "An episode needs its series and season" });

export type PostInput = z.infer<typeof postInputSchema>;

export const MOVIE = { select: { externalId: true, title: true, posterPath: true, releaseDate: true } } as const;
export const SHOW = { select: { externalId: true, name: true, posterPath: true, firstAirDate: true } } as const;

const LIVE = { deletedAt: null, removedAt: null } as const;

const QUOTE_SELECT = {
  id: true,
  body: true,
  spoiler: true,
  createdAt: true,
  deletedAt: true,
  removedAt: true,
  seasonNumber: true,
  episodeNumber: true,
  author: { select: { id: true, username: true, name: true, image: true, suspendedAt: true } },
  movie: MOVIE,
  show: SHOW,
} as const;

export const POST_INCLUDE = {
  author: { select: { id: true, username: true, name: true, image: true, suspendedAt: true } },
  movie: MOVIE,
  show: SHOW,
  list: { select: { id: true, title: true, visibility: true, owner: { select: { username: true } }, items: LIST_COVER_ITEMS, _count: { select: { items: true } } } },
  club: { select: { slug: true, name: true } },
  parent: { select: { id: true, author: { select: { username: true } } } },
  quoteOf: { select: QUOTE_SELECT },
  _count: { select: { likes: true, reposts: true, replies: { where: LIVE } } },
} satisfies Prisma.PostInclude;

type PostRow = Prisma.PostGetPayload<{ include: typeof POST_INCLUDE }>;

export interface TitleView {
  kind: "movie" | "tv";
  href: string;
  name: string;
  posterPath: string | null;
  year?: string;
  season?: number;
  episode?: number;
}

export interface PostView {
  id: string;
  /** Empty when the post is gone. */
  body: string;
  gone: null | "deleted" | "removed";
  spoiler: boolean;
  createdAt: string;
  author: { username: string | null; name: string | null; image: string | null };
  mine: boolean;
  /** Not the viewer's, but theirs to take down (a site moderator, or running the post's club). */
  removable: boolean;
  title: TitleView | null;
  list: null | { id: string; title: string; posters: Array<string | null>; count: number };
  club: null | { slug: string; name: string };
  /** A reply: the post above (null id when that post was deleted outright). */
  replyTo: null | { id: string | null; username: string | null };
  quote: null | {
    id: string;
    body: string;
    gone: boolean;
    spoiler: boolean;
    createdAt: string;
    author: { username: string | null; name: string | null; image: string | null };
    title: TitleView | null;
  };
  counts: { likes: number; replies: number; reposts: number };
  liked: boolean;
  reposted: boolean;
}

export function titleView(
  movie: { externalId: string; title: string; posterPath: string | null; releaseDate: Date | null } | null,
  show: { externalId: string; name: string; posterPath: string | null; firstAirDate: Date | null } | null,
  season?: number | null,
  episode?: number | null
): TitleView | null {
  if (movie) return { kind: "movie", href: `/movies/${movie.externalId}`, name: movie.title, posterPath: movie.posterPath, year: yearOf(movie.releaseDate) };
  if (show) {
    const base = `/shows/${show.externalId}`;
    const href = season != null && episode != null ? `${base}/season/${season}/episode/${episode}` : season != null ? `${base}/season/${season}` : base;
    return { kind: "tv", href, name: show.name, posterPath: show.posterPath, year: yearOf(show.firstAirDate), season: season ?? undefined, episode: episode ?? undefined };
  }
  return null;
}

/** Posts the viewer may see: not taken down, by a visible member, and no block either way. */
export function visiblePostWhere(blocked: string[]): Prisma.PostWhereInput {
  return { removedAt: null, author: { username: { not: null }, suspendedAt: null, id: { notIn: blocked } } };
}

export async function viewerBlocks(viewer: Viewer | null): Promise<string[]> {
  return viewer ? [...(await getBlockedIds(viewer.id))] : [];
}

/** Rows to views, with what the viewer has liked and reposted. */
export async function toViews(viewer: Viewer | null, rows: PostRow[], blocked: string[] = []): Promise<PostView[]> {
  const ids = rows.map((r) => r.id);
  const [likes, reposts] =
    viewer && ids.length
      ? await Promise.all([
          prisma.postLike.findMany({ where: { userId: viewer.id, postId: { in: ids } }, select: { postId: true } }),
          prisma.repost.findMany({ where: { userId: viewer.id, postId: { in: ids } }, select: { postId: true } }),
        ])
      : [[], []];
  const liked = new Set(likes.map((l) => l.postId));
  const reposted = new Set(reposts.map((r) => r.postId));
  const clubIds = [...new Set(rows.map((r) => r.clubId).filter((c): c is string => !!c))];
  const runs = new Set(
    viewer && clubIds.length
      ? (await prisma.clubMember.findMany({ where: { userId: viewer.id, clubId: { in: clubIds }, role: { in: ["OWNER", "MOD"] } }, select: { clubId: true } })).map((m) => m.clubId)
      : []
  );
  return rows.map((r) => {
    const gone = r.removedAt ? "removed" : r.deletedAt ? "deleted" : null;
    const q = r.quoteOf;
    const quoteHidden = !q || !!q.deletedAt || !!q.removedAt || !!q.author.suspendedAt || !q.author.username || blocked.includes(q.author.id);
    return {
      id: r.id,
      body: gone ? "" : r.body,
      gone,
      spoiler: r.spoiler,
      createdAt: r.createdAt.toISOString(),
      author: { username: r.author.username, name: r.author.name, image: r.author.image },
      mine: viewer?.id === r.authorId,
      removable: viewer?.id !== r.authorId && (!!viewer?.isAdmin || (!!r.clubId && runs.has(r.clubId))),
      title: gone ? null : titleView(r.movie, r.show, r.seasonNumber, r.episodeNumber),
      list:
        !gone && r.list && r.list.visibility === "PUBLIC"
          ? { id: r.list.id, title: r.list.title, posters: coverPosters(r.list.items), count: r.list._count.items }
          : null,
      club: r.club ? { slug: r.club.slug, name: r.club.name } : null,
      replyTo: r.parent ? { id: r.parent.id, username: r.parent.author.username } : r.isReply ? { id: null, username: null } : null,
      quote:
        gone || !q
          ? null
          : {
              id: q.id,
              body: quoteHidden ? "" : q.body,
              gone: quoteHidden,
              spoiler: q.spoiler,
              createdAt: q.createdAt.toISOString(),
              author: { username: q.author.username, name: q.author.name, image: q.author.image },
              title: quoteHidden ? null : titleView(q.movie, q.show, q.seasonNumber, q.episodeNumber),
            },
      counts: { likes: r._count.likes, replies: r._count.replies, reposts: r._count.reposts },
      liked: liked.has(r.id),
      reposted: reposted.has(r.id),
    };
  });
}

export async function loadPostView(viewer: Viewer | null, id: string): Promise<PostView | null> {
  const blocked = await viewerBlocks(viewer);
  const row = await prisma.post.findFirst({ where: { id, ...visiblePostWhere(blocked) }, include: POST_INCLUDE });
  return row ? (await toViews(viewer, [row], blocked))[0] : null;
}

// ─── Timeline ────────────────────────────────────────────────────────────────

export type TimelineItem =
  | { kind: "post"; key: string; at: number; post: PostView; repostedBy?: { username: string | null; name: string | null } }
  | { kind: "activity"; key: string; at: number; activity: FeedActivity };

/**
 * The home timeline. "following": posts, reposts and activity from the people
 * the viewer follows (and their own posts), plus posts in their clubs.
 * "everyone": every public post, newest first. The cursor is the time of the
 * last item shown.
 */
export async function loadTimeline(viewer: Viewer | null, mode: "following" | "everyone", cursor?: string | null) {
  const blocked = await viewerBlocks(viewer);
  const before = cursor && /^\d{1,15}$/.test(cursor) ? new Date(Number(cursor)) : null;
  const when = before ? { createdAt: { lt: before } } : {};
  const visible = { ...visiblePostWhere(blocked), deletedAt: null };

  let postWhere: Prisma.PostWhereInput;
  let repostWhere: Prisma.RepostWhereInput | null = null;
  let activity: Promise<{ items: FeedActivity[]; next: string | null }> = Promise.resolve({ items: [], next: null });

  if (mode === "following" && viewer) {
    const follows = await followingIds(viewer.id);
    const people = [viewer.id, ...follows];
    const clubs = (await prisma.clubMember.findMany({ where: { userId: viewer.id, role: { not: "BANNED" } }, select: { clubId: true } })).map((c) => c.clubId);
    postWhere = { ...visible, ...when, isReply: false, OR: [{ authorId: { in: people } }, ...(clubs.length ? [{ clubId: { in: clubs } }] : [])] };
    repostWhere = { ...when, userId: { in: people }, user: { suspendedAt: null }, post: visible };
    if (follows.length) activity = loadActivity(viewer, follows, before ? `${before.getTime()}.` : null);
  } else {
    postWhere = { ...visible, ...when, isReply: false };
  }

  const [posts, reposts, acts] = await Promise.all([
    prisma.post.findMany({ where: postWhere, include: POST_INCLUDE, orderBy: { createdAt: "desc" }, take: PAGE_SIZE + 1 }),
    repostWhere
      ? prisma.repost.findMany({
          where: repostWhere,
          include: { user: { select: { username: true, name: true } }, post: { include: POST_INCLUDE } },
          orderBy: { createdAt: "desc" },
          take: PAGE_SIZE + 1,
        })
      : Promise.resolve([]),
    activity,
  ]);

  const views = new Map((await toViews(viewer, [...posts, ...reposts.map((r) => r.post)], blocked)).map((v) => [v.id, v]));
  const merged: TimelineItem[] = [
    ...posts.map((p) => ({ kind: "post" as const, key: `p:${p.id}`, at: p.createdAt.getTime(), post: views.get(p.id)! })),
    ...reposts.map((r) => ({ kind: "post" as const, key: `r:${r.userId}:${r.postId}`, at: r.createdAt.getTime(), post: views.get(r.postId)!, repostedBy: r.user })),
    ...acts.items.map((a) => ({ kind: "activity" as const, key: `a:${a.id}`, at: a.createdAt.getTime(), activity: a })),
  ].sort((a, b) => b.at - a.at);

  // A post shows once: where it (or its newest repost) first appears.
  const seen = new Set<string>();
  const items: TimelineItem[] = [];
  for (const item of merged) {
    if (item.kind === "post") {
      if (seen.has(item.post.id)) continue;
      seen.add(item.post.id);
    }
    items.push(item);
    if (items.length === PAGE_SIZE) break;
  }
  const more = merged.length > items.length || posts.length > PAGE_SIZE || reposts.length > PAGE_SIZE || !!acts.next;
  return { items, next: more && items.length ? String(items[items.length - 1].at) : null };
}

// ─── Threads ─────────────────────────────────────────────────────────────────

/** A post with the posts above it (oldest first) and its direct replies (oldest first). */
export async function loadThread(viewer: Viewer | null, id: string) {
  const blocked = await viewerBlocks(viewer);
  // The post itself may be a deleted placeholder; that's still worth showing with its replies.
  const row = await prisma.post.findFirst({ where: { id, ...visiblePostWhere(blocked) }, include: POST_INCLUDE });
  if (!row) return null;

  const ancestors: PostRow[] = [];
  let parentId = row.parentId;
  for (let depth = 0; parentId && depth < 12; depth++) {
    const parent = await prisma.post.findFirst({ where: { id: parentId }, include: POST_INCLUDE });
    if (!parent) break;
    ancestors.unshift(parent);
    parentId = parent.parentId;
  }
  const replies = await prisma.post.findMany({
    where: { parentId: row.id, ...visiblePostWhere(blocked), deletedAt: null },
    include: POST_INCLUDE,
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  const views = await toViews(viewer, [...ancestors, row, ...replies], blocked);
  // An ancestor by someone the viewer can't see is shown as unavailable, not skipped, so the thread still reads in order.
  const hidden = (r: PostRow) => blocked.includes(r.authorId) || !!r.removedAt || !!r.author.suspendedAt || !r.author.username;
  const ancestorViews = views.slice(0, ancestors.length).map((v, i) => (hidden(ancestors[i]) ? { ...v, body: "", gone: "removed" as const, title: null, quote: null, list: null } : v));
  return { ancestors: ancestorViews, post: views[ancestors.length], replies: views.slice(ancestors.length + 1) };
}

/** Top-level posts about a title (or one episode of it), newest first. */
export async function loadTitlePosts(
  viewer: Viewer | null,
  target: { movieId: string } | { showId: string; season?: number; episode?: number },
  cursor?: string | null,
  take = PAGE_SIZE
) {
  const blocked = await viewerBlocks(viewer);
  const before = cursor && /^\d{1,15}$/.test(cursor) ? new Date(Number(cursor)) : null;
  const where: Prisma.PostWhereInput = {
    ...visiblePostWhere(blocked),
    deletedAt: null,
    isReply: false,
    ...(before ? { createdAt: { lt: before } } : {}),
    ...("movieId" in target
      ? { movieId: target.movieId }
      : { showId: target.showId, ...(target.episode !== undefined ? { seasonNumber: target.season, episodeNumber: target.episode } : {}) }),
  };
  const rows = await prisma.post.findMany({ where, include: POST_INCLUDE, orderBy: { createdAt: "desc" }, take: take + 1 });
  const posts = await toViews(viewer, rows.slice(0, take), blocked);
  return { posts, next: rows.length > take ? String(rows[take - 1].createdAt.getTime()) : null };
}

/** A member's own posts (top-level, or with replies), newest first. */
export async function loadAuthorPosts(viewer: Viewer | null, authorId: string, opts: { replies?: boolean; cursor?: string | null } = {}) {
  const blocked = await viewerBlocks(viewer);
  const before = opts.cursor && /^\d{1,15}$/.test(opts.cursor) ? new Date(Number(opts.cursor)) : null;
  const rows = await prisma.post.findMany({
    where: {
      authorId,
      ...visiblePostWhere(blocked),
      deletedAt: null,
      ...(opts.replies ? {} : { isReply: false }),
      ...(before ? { createdAt: { lt: before } } : {}),
    },
    include: POST_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: PAGE_SIZE + 1,
  });
  const posts = await toViews(viewer, rows.slice(0, PAGE_SIZE), blocked);
  return { posts, next: rows.length > PAGE_SIZE ? String(rows[PAGE_SIZE - 1].createdAt.getTime()) : null };
}

/** A club's posts (top-level), newest first. */
export async function loadClubPosts(viewer: Viewer | null, clubId: string, cursor?: string | null) {
  const blocked = await viewerBlocks(viewer);
  const before = cursor && /^\d{1,15}$/.test(cursor) ? new Date(Number(cursor)) : null;
  const rows = await prisma.post.findMany({
    where: { clubId, isReply: false, ...visiblePostWhere(blocked), deletedAt: null, ...(before ? { createdAt: { lt: before } } : {}) },
    include: POST_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: PAGE_SIZE + 1,
  });
  const posts = await toViews(viewer, rows.slice(0, PAGE_SIZE), blocked);
  return { posts, next: rows.length > PAGE_SIZE ? String(rows[PAGE_SIZE - 1].createdAt.getTime()) : null };
}

/** Posts with a #tag, newest first. */
export async function loadTagPosts(viewer: Viewer | null, tag: string, cursor?: string | null) {
  const blocked = await viewerBlocks(viewer);
  const before = cursor && /^\d{1,15}$/.test(cursor) ? new Date(Number(cursor)) : null;
  const rows = await prisma.post.findMany({
    where: { ...visiblePostWhere(blocked), deletedAt: null, tags: { some: { tag } }, ...(before ? { createdAt: { lt: before } } : {}) },
    include: POST_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: PAGE_SIZE + 1,
  });
  const posts = await toViews(viewer, rows.slice(0, PAGE_SIZE), blocked);
  return { posts, next: rows.length > PAGE_SIZE ? String(rows[PAGE_SIZE - 1].createdAt.getTime()) : null };
}

/** The most-used #tags of the last week. */
export async function trendingTags(limit = 8) {
  const rows = await prisma.postTag.groupBy({
    by: ["tag"],
    where: { createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) }, post: { removedAt: null, deletedAt: null } },
    _count: { tag: true },
    orderBy: { _count: { tag: "desc" } },
    take: limit,
  });
  return rows.map((r) => ({ tag: r.tag, count: r._count.tag }));
}

/** Films and series people have posted about most this week. */
export async function trendingTitles(limit = 6) {
  const since = { createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) }, removedAt: null, deletedAt: null };
  const [films, series] = await Promise.all([
    prisma.post.groupBy({ by: ["movieId"], where: { ...since, movieId: { not: null } }, _count: { movieId: true }, orderBy: { _count: { movieId: "desc" } }, take: limit }),
    prisma.post.groupBy({ by: ["showId"], where: { ...since, showId: { not: null } }, _count: { showId: true }, orderBy: { _count: { showId: "desc" } }, take: limit }),
  ]);
  const [movies, shows] = await Promise.all([
    prisma.movie.findMany({ where: { id: { in: films.map((f) => f.movieId!) } }, select: { id: true, ...MOVIE.select } }),
    prisma.tVShow.findMany({ where: { id: { in: series.map((s) => s.showId!) } }, select: { id: true, ...SHOW.select } }),
  ]);
  const byMovie = new Map(movies.map((m) => [m.id, m]));
  const byShow = new Map(shows.map((s) => [s.id, s]));
  return [
    ...films.flatMap((f) => (byMovie.get(f.movieId!) ? [{ title: titleView(byMovie.get(f.movieId!)!, null)!, posts: f._count.movieId }] : [])),
    ...series.flatMap((s) => (byShow.get(s.showId!) ? [{ title: titleView(null, byShow.get(s.showId!)!)!, posts: s._count.showId }] : [])),
  ]
    .sort((a, b) => b.posts - a.posts)
    .slice(0, limit);
}
