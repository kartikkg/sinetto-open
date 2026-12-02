import { prisma } from "@/lib/db/client";
import { HttpError } from "@/lib/api/http";
import { resolveTitle } from "@/lib/social/lists";
import { handle, notifySocial } from "@/lib/social/notify";
import { getBlockedIds, isBlockedBetween, type Viewer } from "@/lib/social/viewer";
import { roleIn } from "./clubs";
import { mentionsIn, tagsIn } from "./text";
import type { PostInput } from "./posts";

/**
 * Writing posts. Checks that what a post points at (a reply's parent, a
 * quoted post, a list, a club) exists and that the author may use it, then
 * records its @mentions and #tags and tells the people involved.
 */

const snippet = (text: string, max = 80) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

async function usablePost(viewer: Viewer, id: string, what: string) {
  const post = await prisma.post.findUnique({
    where: { id },
    select: { id: true, authorId: true, rootId: true, clubId: true, deletedAt: true, removedAt: true, author: { select: { username: true, suspendedAt: true } } },
  });
  if (!post || post.deletedAt || post.removedAt || post.author.suspendedAt || !post.author.username) throw new HttpError(404, `That ${what} is no longer there`);
  if (await isBlockedBetween(viewer.id, post.authorId)) throw new HttpError(404, `That ${what} is no longer there`);
  return post;
}

export async function createPost(viewer: Viewer, input: PostInput) {
  const parent = input.parentId ? await usablePost(viewer, input.parentId, "post") : null;
  const quoted = input.quoteOfId ? await usablePost(viewer, input.quoteOfId, "post") : null;

  // Replies stay in their club; posting in a club means belonging to it.
  const clubId = parent?.clubId ?? input.clubId ?? null;
  if (clubId) {
    const member = await prisma.clubMember.findUnique({ where: { clubId_userId: { clubId, userId: viewer.id } } });
    if (!member) throw new HttpError(403, "Join the club to post in it");
    if (member.role === "BANNED") throw new HttpError(403, "You can't post in this club");
  }

  let listId: string | null = null;
  if (input.listId) {
    const list = await prisma.list.findUnique({ where: { id: input.listId }, select: { id: true, visibility: true, ownerId: true } });
    if (!list || list.visibility !== "PUBLIC" || (await isBlockedBetween(viewer.id, list.ownerId))) throw new HttpError(404, "That list isn't public");
    listId = list.id;
  }

  const title = input.title ? await resolveTitle(input.title) : null;
  const body = input.body.trim();

  const post = await prisma.post.create({
    data: {
      authorId: viewer.id,
      body,
      spoiler: !!input.spoiler,
      ...(title ?? {}),
      seasonNumber: input.title?.kind === "tv" ? (input.season ?? null) : null,
      episodeNumber: input.title?.kind === "tv" ? (input.episode ?? null) : null,
      listId,
      clubId,
      parentId: parent?.id ?? null,
      rootId: parent ? (parent.rootId ?? parent.id) : null,
      isReply: !!parent,
      quoteOfId: quoted?.id ?? null,
    },
  });

  const mentioned = await recordText(viewer, post, body);
  const link = `/posts/${post.id}`;
  const text = snippet(body || "(no text)");
  const told = new Set<string>();
  if (parent && parent.authorId !== viewer.id) {
    told.add(parent.authorId);
    await notifySocial({ userId: parent.authorId, actorId: viewer.id, type: "COMMENT", title: `${handle(viewer)} replied to your post`, body: text, linkUrl: link, repeat: "always" });
  }
  if (quoted && quoted.authorId !== viewer.id && !told.has(quoted.authorId)) {
    told.add(quoted.authorId);
    await notifySocial({ userId: quoted.authorId, actorId: viewer.id, type: "MENTION", title: `${handle(viewer)} quoted your post`, body: text, linkUrl: link, repeat: "always" });
  }
  for (const u of mentioned) {
    if (told.has(u.id)) continue;
    await notifySocial({ userId: u.id, actorId: viewer.id, type: "MENTION", title: `${handle(viewer)} mentioned you`, body: text, linkUrl: link, repeat: "always" });
  }
  return post;
}

/**
 * A post's #tags and the @mentioned people who can see it, replacing what was
 * recorded before (for edits). Returns the people mentioned for the first time.
 */
async function recordText(viewer: Viewer, post: { id: string; createdAt: Date }, body: string) {
  const tags = tagsIn(body);
  const names = mentionsIn(body);
  const blocked = await getBlockedIds(viewer.id);
  const mentioned = names.length
    ? (await prisma.user.findMany({ where: { username: { in: names }, suspendedAt: null }, select: { id: true } })).filter(
        (u) => u.id !== viewer.id && !blocked.has(u.id)
      )
    : [];
  const before = new Set((await prisma.postMention.findMany({ where: { postId: post.id }, select: { userId: true } })).map((m) => m.userId));
  await prisma.$transaction([
    prisma.postTag.deleteMany({ where: { postId: post.id } }),
    // Dated from the post, so an edit doesn't make an old tag look new.
    prisma.postTag.createMany({ data: tags.map((tag) => ({ postId: post.id, tag, createdAt: post.createdAt })) }),
    prisma.postMention.deleteMany({ where: { postId: post.id } }),
    prisma.postMention.createMany({ data: mentioned.map((u) => ({ postId: post.id, userId: u.id })) }),
  ]);
  return mentioned.filter((u) => !before.has(u.id));
}

/**
 * The author deletes a post: its words go, and it stays as a placeholder if
 * others replied to it (so their replies still make sense); without replies,
 * it's removed completely. A moderator takes it down instead (kept for the record).
 */
export async function deletePost(viewer: Viewer, id: string) {
  const post = await prisma.post.findUnique({ where: { id }, select: { authorId: true, clubId: true, _count: { select: { replies: true } } } });
  if (!post) throw new HttpError(404, "That post is no longer there");
  if (post.authorId !== viewer.id) {
    // Site moderators anywhere; a club's owner and moderators in their club.
    const runsClub = post.clubId ? ["OWNER", "MOD"].includes((await roleIn(post.clubId, viewer.id)) ?? "") : false;
    if (!viewer.isAdmin && !runsClub) throw new HttpError(403, "That's not your post");
    await prisma.post.update({ where: { id }, data: { removedAt: new Date() } });
    return "removed";
  }
  if (post._count.replies === 0) {
    await prisma.post.delete({ where: { id } });
  } else {
    await prisma.$transaction([
      prisma.post.update({ where: { id }, data: { deletedAt: new Date(), body: "" } }),
      prisma.postTag.deleteMany({ where: { postId: id } }),
      prisma.postMention.deleteMany({ where: { postId: id } }),
    ]);
  }
  return "deleted";
}

export async function setLike(viewer: Viewer, id: string, on: boolean) {
  const post = await usablePost(viewer, id, "post");
  if (on) {
    const created = await prisma.postLike
      .create({ data: { userId: viewer.id, postId: id } })
      .then(() => true)
      .catch(() => false);
    if (created) {
      await notifySocial({ userId: post.authorId, actorId: viewer.id, type: "LIKE", title: `${handle(viewer)} liked your post`, body: "", linkUrl: `/posts/${id}`, repeat: "once" });
    }
  } else {
    await prisma.postLike.deleteMany({ where: { userId: viewer.id, postId: id } });
  }
  return prisma.postLike.count({ where: { postId: id } });
}

export async function setRepost(viewer: Viewer, id: string, on: boolean) {
  const post = await usablePost(viewer, id, "post");
  if (on) {
    if (post.authorId === viewer.id) throw new HttpError(400, "You can't repost your own post");
    const created = await prisma.repost
      .create({ data: { userId: viewer.id, postId: id } })
      .then(() => true)
      .catch(() => false);
    if (created) {
      await notifySocial({ userId: post.authorId, actorId: viewer.id, type: "LIKE", title: `${handle(viewer)} reposted your post`, body: "", linkUrl: `/posts/${id}`, repeat: "once" });
    }
  } else {
    await prisma.repost.deleteMany({ where: { userId: viewer.id, postId: id } });
  }
  return prisma.repost.count({ where: { postId: id } });
}
