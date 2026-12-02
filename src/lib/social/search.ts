import { prisma } from "@/lib/db/client";
import { LIST_COVER_ITEMS } from "./lists";
import { getBlockedIds, type Viewer } from "./viewer";

/** Everything a search over the community has to leave out. */
async function visiblePeople(viewer: Viewer | null) {
  const blocked = viewer ? [...(await getBlockedIds(viewer.id))] : [];
  return { username: { not: null }, suspendedAt: null, id: { notIn: blocked } } as const;
}

/** Members whose handle starts with, or whose name contains, the query. */
export async function searchMembers(viewer: Viewer | null, q: string, take = 12) {
  const term = q.trim().replace(/^@/, "");
  if (term.length < 2) return [];
  const visible = await visiblePeople(viewer);
  const people = await prisma.user.findMany({
    where: { ...visible, OR: [{ username: { startsWith: term.toLowerCase() } }, { name: { contains: term } }] },
    orderBy: [{ followers: { _count: "desc" } }],
    take,
    select: { id: true, name: true, username: true, image: true, bio: true, _count: { select: { followers: true } } },
  });
  if (!viewer) return people.map((p) => ({ ...p, viewerFollows: false }));
  const follows = await prisma.follow.findMany({
    where: { followerId: viewer.id, followingId: { in: people.map((p) => p.id) } },
    select: { followingId: true },
  });
  const set = new Set(follows.map((f) => f.followingId));
  return people.map((p) => ({ ...p, viewerFollows: set.has(p.id) }));
}

/** Public lists whose title or description matches, most liked first. */
export async function searchLists(viewer: Viewer | null, q: string, take = 8) {
  const term = q.trim();
  if (term.length < 2) return [];
  const owner = await visiblePeople(viewer);
  return prisma.list.findMany({
    where: {
      visibility: "PUBLIC",
      items: { some: {} },
      owner,
      OR: [{ title: { contains: term } }, { description: { contains: term } }],
    },
    orderBy: [{ likes: { _count: "desc" } }, { updatedAt: "desc" }],
    take,
    select: {
      id: true,
      title: true,
      visibility: true,
      owner: { select: { name: true, username: true, image: true } },
      items: LIST_COVER_ITEMS,
      _count: { select: { items: true, likes: true } },
    },
  });
}
