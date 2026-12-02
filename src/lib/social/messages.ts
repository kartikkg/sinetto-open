import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { HttpError, isUniqueViolation } from "@/lib/api/http";
import { ensureMovie, ensureShow } from "@/lib/db/ensure-content";
import { loadListWithAccess, PUBLIC_USER_SELECT } from "./access";
import { coverPosters, LIST_COVER_ITEMS } from "./lists";
import { yearOf } from "./titles";
import { getBlockedIds, isBlockedBetween, type Viewer } from "./viewer";

export const messageBodySchema = z.string().trim().max(2000, "Keep messages to 2000 characters");
export const attachmentSchema = z.string().regex(/^(?:(?:movie|tv):[1-9]\d{0,9}|list:[\w-]{1,40})$/, "Invalid attachment");

/** Until the other person accepts, a request can hold this many messages. */
export const REQUEST_MESSAGE_LIMIT = 3;

const pairKeyOf = (a: string, b: string) => [a, b].sort().join(":");

const MEMBER_INCLUDE = { user: { select: PUBLIC_USER_SELECT } } as const;

/**
 * The viewer's conversation with `target`, created the first time. It lands
 * in the target's Requests unless the target follows the viewer.
 */
export async function openConversation(viewer: Viewer, target: { id: string; username: string | null; suspendedAt: Date | null }): Promise<string> {
  if (target.id === viewer.id) throw new HttpError(400, "You can't message yourself");
  if (!target.username || target.suspendedAt || (await isBlockedBetween(viewer.id, target.id))) throw new HttpError(404, "User not found");

  const pairKey = pairKeyOf(viewer.id, target.id);
  const existing = await prisma.conversation.findUnique({ where: { pairKey }, select: { id: true } });
  if (existing) return existing.id;

  const followsViewer = !!(await prisma.follow.findUnique({ where: { followerId_followingId: { followerId: target.id, followingId: viewer.id } } }));
  try {
    const created = await prisma.conversation.create({
      data: {
        pairKey,
        members: { create: [{ userId: viewer.id, accepted: true }, { userId: target.id, accepted: followsViewer }] },
      },
      select: { id: true },
    });
    return created.id;
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const raced = await prisma.conversation.findUnique({ where: { pairKey }, select: { id: true } });
    if (!raced) throw err;
    return raced.id;
  }
}

/** A conversation the viewer is in, with both memberships, or null. */
export async function loadConversation(viewer: Viewer, conversationId: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { members: { include: MEMBER_INCLUDE } },
  });
  const me = conversation?.members.find((m) => m.userId === viewer.id);
  if (!conversation || !me) return null;
  const other = conversation.members.find((m) => m.userId !== viewer.id) ?? null;
  const blocked = other ? (await getBlockedIds(viewer.id)).has(other.userId) : false;
  return { conversation, me, other, blocked };
}

export type LoadedConversation = NonNullable<Awaited<ReturnType<typeof loadConversation>>>;

/**
 * Sends a message. Replying to a request accepts it. While the other person
 * hasn't accepted, only a few messages can be sent, so requests can't be used
 * to flood someone.
 */
export async function sendMessage(viewer: Viewer, loaded: LoadedConversation, body: string, attachment?: string) {
  const { conversation, me, other, blocked } = loaded;
  if (!other) throw new HttpError(410, "This account no longer exists");
  if (blocked) throw new HttpError(403, "You can't message this person");
  if (other.user.suspendedAt) throw new HttpError(403, "This account is suspended");
  if (!body && !attachment) throw new HttpError(400, "Write a message first");

  if (!other.accepted) {
    const sent = await prisma.message.count({ where: { conversationId: conversation.id, senderId: viewer.id } });
    if (sent >= REQUEST_MESSAGE_LIMIT) {
      throw new HttpError(429, `Wait for @${other.user.username} to accept your message request before sending more`);
    }
  }

  if (attachment) {
    const [kind, id] = attachment.split(":");
    if (kind === "movie") await ensureMovie(id);
    else if (kind === "tv") await ensureShow(id);
    else if (!(await loadListWithAccess(id, viewer))?.access.view) throw new HttpError(404, "List not found");
  }

  const now = new Date();
  const [message] = await prisma.$transaction([
    prisma.message.create({ data: { conversationId: conversation.id, senderId: viewer.id, body, attachment: attachment ?? null, createdAt: now } }),
    prisma.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: now } }),
    prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId: conversation.id, userId: viewer.id } },
      data: { lastReadAt: now, ...(me.accepted ? {} : { accepted: true }) },
    }),
  ]);
  return message;
}

export interface MessageView {
  id: string;
  mine: boolean;
  body: string;
  createdAt: string;
  attachment:
    | { kind: "movie" | "tv"; href: string; title: string; posterPath: string | null; year?: string }
    | { kind: "list"; href: string; title: string; posters: string[]; count: number; owner: string | null }
    | { kind: "unavailable"; label: string }
    | null;
}

/** Messages as the thread shows them, with shared titles and lists filled in (as far as the viewer may see them). */
export async function viewMessages(viewer: Viewer, messages: Array<{ id: string; senderId: string; body: string; createdAt: Date; attachment: string | null }>): Promise<MessageView[]> {
  const refs = messages.map((m) => m.attachment).filter((a): a is string => !!a);
  const ids = (kind: string) => refs.filter((r) => r.startsWith(`${kind}:`)).map((r) => r.slice(kind.length + 1));

  const [movies, shows] = await Promise.all([
    ids("movie").length ? prisma.movie.findMany({ where: { externalId: { in: ids("movie") } }, select: { externalId: true, title: true, posterPath: true, releaseDate: true } }) : [],
    ids("tv").length ? prisma.tVShow.findMany({ where: { externalId: { in: ids("tv") } }, select: { externalId: true, name: true, posterPath: true, firstAirDate: true } }) : [],
  ]);
  const lists = new Map<string, MessageView["attachment"]>();
  for (const listId of new Set(ids("list"))) {
    const found = await loadListWithAccess(listId, viewer);
    if (!found?.access.view) {
      lists.set(listId, { kind: "unavailable", label: "A list you can't see" });
      continue;
    }
    const [items, count] = await Promise.all([
      prisma.listItem.findMany({ where: { listId }, ...LIST_COVER_ITEMS }),
      prisma.listItem.count({ where: { listId } }),
    ]);
    lists.set(listId, { kind: "list", href: `/lists/${listId}`, title: found.list.title, posters: coverPosters(items), count, owner: found.list.owner.username });
  }

  return messages.map((m) => {
    let attachment: MessageView["attachment"] = null;
    if (m.attachment) {
      const [kind, id] = m.attachment.split(":");
      if (kind === "movie") {
        const movie = movies.find((x) => x.externalId === id);
        attachment = movie ? { kind: "movie", href: `/movies/${id}`, title: movie.title, posterPath: movie.posterPath, year: yearOf(movie.releaseDate) } : { kind: "unavailable", label: "A film" };
      } else if (kind === "tv") {
        const show = shows.find((x) => x.externalId === id);
        attachment = show ? { kind: "tv", href: `/shows/${id}`, title: show.name, posterPath: show.posterPath, year: yearOf(show.firstAirDate) } : { kind: "unavailable", label: "A series" };
      } else {
        attachment = lists.get(id) ?? { kind: "unavailable", label: "A list" };
      }
    }
    return { id: m.id, mine: m.senderId === viewer.id, body: m.body, createdAt: m.createdAt.toISOString(), attachment };
  });
}

/** Messages the viewer can see in a conversation (after they last deleted it), oldest first. */
export async function recentMessages(loaded: LoadedConversation, options: { after?: Date; take?: number } = {}) {
  const { conversation, me } = loaded;
  const floor = [me.clearedAt, options.after].filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
  const rows = await prisma.message.findMany({
    where: { conversationId: conversation.id, ...(floor ? { createdAt: { gt: floor } } : {}) },
    orderBy: { createdAt: "desc" },
    take: options.take ?? 100,
    select: { id: true, senderId: true, body: true, createdAt: true, attachment: true },
  });
  return rows.reverse();
}

/** The viewer's conversations for Inbox or Requests, most recent first, hiding anyone across a block. */
export async function inbox(viewer: Viewer, tab: "inbox" | "requests") {
  const blocked = await getBlockedIds(viewer.id);
  const memberships = await prisma.conversationMember.findMany({
    where: { userId: viewer.id, accepted: tab === "inbox" },
    include: { conversation: { include: { members: { where: { userId: { not: viewer.id } }, include: MEMBER_INCLUDE } } } },
    orderBy: { conversation: { lastMessageAt: "desc" } },
    take: 200,
  });
  if (memberships.length === 0) return [];

  // Each conversation's latest message in one query (a nested take would load every message).
  const ids = memberships.map((m) => m.conversationId);
  const lastRows = await prisma.$queryRaw<Array<{ conversationId: string; senderId: string; body: string; attachment: string | null; createdAt: Date | string | number }>>`
    SELECT m."conversationId", m."senderId", m."body", m."attachment", m."createdAt"
    FROM "Message" m
    JOIN (SELECT "conversationId", MAX("createdAt") AS at FROM "Message" WHERE "conversationId" IN (${Prisma.join(ids)}) GROUP BY "conversationId") latest
      ON latest."conversationId" = m."conversationId" AND latest.at = m."createdAt"`;
  const lastBy = new Map(lastRows.map((r) => [r.conversationId, { ...r, createdAt: new Date(r.createdAt) }]));

  return memberships.flatMap((m) => {
    const last = lastBy.get(m.conversationId);
    const other = m.conversation.members[0];
    if (!last || (m.clearedAt && last.createdAt <= m.clearedAt)) return [];
    if (other && (blocked.has(other.userId) || (other.user.suspendedAt && !viewer.isAdmin))) return [];
    return [
      {
        id: m.conversationId,
        other: other?.user ?? null,
        last: { mine: last.senderId === viewer.id, text: last.body || (last.attachment ? "Shared something" : ""), at: last.createdAt },
        unread: last.senderId !== viewer.id && last.createdAt > m.lastReadAt,
      },
    ];
  });
}

/** Conversations with messages the user hasn't read, for the navbar badge. Requests included. */
export async function unreadConversationCount(userId: string): Promise<number> {
  const blocked = [...(await getBlockedIds(userId))];
  const rows = await prisma.$queryRaw<Array<{ n: number | bigint }>>`
    SELECT COUNT(DISTINCT m."conversationId") AS n
    FROM "ConversationMember" cm
    JOIN "Message" m ON m."conversationId" = cm."conversationId"
    WHERE cm."userId" = ${userId}
      AND m."senderId" <> ${userId}
      AND m."createdAt" > cm."lastReadAt"
      AND (cm."clearedAt" IS NULL OR m."createdAt" > cm."clearedAt")
      ${blocked.length ? Prisma.sql`AND m."senderId" NOT IN (${Prisma.join(blocked)})` : Prisma.empty}`;
  return Number(rows[0]?.n ?? 0);
}
