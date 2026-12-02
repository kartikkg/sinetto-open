import { prisma } from "@/lib/db/client";
import { getBlockedIds, type Viewer } from "./viewer";

const MAX_SHOWN = 200;

/**
 * Who liked a list, review or post, or saved a list, newest first: only people with
 * a profile, not suspended, and not blocked either way. The caller checks the
 * viewer may see the list or review itself (and, for saves, owns the list).
 */
export async function likersOf(target: { listId: string } | { reviewId: string } | { savedListId: string } | { postId: string }, viewer: Viewer | null) {
  const blocked = viewer ? [...(await getBlockedIds(viewer.id))] : [];
  const user = { username: { not: null }, suspendedAt: null, id: { notIn: blocked } };
  const select = { user: { select: { name: true, username: true, image: true } } } as const;
  const order = { createdAt: "desc" } as const;
  const rows =
    "listId" in target
      ? await prisma.listLike.findMany({ where: { listId: target.listId, user }, orderBy: order, take: MAX_SHOWN, select })
      : "savedListId" in target
        ? await prisma.listSave.findMany({ where: { listId: target.savedListId, user }, orderBy: order, take: MAX_SHOWN, select })
        : "postId" in target
          ? await prisma.postLike.findMany({ where: { postId: target.postId, user }, orderBy: order, take: MAX_SHOWN, select })
          : await prisma.reviewLike.findMany({ where: { reviewId: target.reviewId, user }, orderBy: order, take: MAX_SHOWN, select });
  return rows.map((r) => r.user);
}
