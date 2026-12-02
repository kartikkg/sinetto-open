import { prisma } from "@/lib/db/client";
import { getBlockedIds, type Viewer } from "@/lib/social/viewer";

/** People worth following: well-followed members the viewer doesn't follow yet (nor has blocked). */
export async function peopleToFollow(viewer: Viewer, take = 6) {
  const [blocked, followed] = await Promise.all([
    getBlockedIds(viewer.id),
    prisma.follow.findMany({ where: { followerId: viewer.id }, select: { followingId: true } }),
  ]);
  const exclude = [viewer.id, ...blocked, ...followed.map((f) => f.followingId)];
  return prisma.user.findMany({
    where: { username: { not: null }, suspendedAt: null, id: { notIn: exclude } },
    orderBy: [{ followers: { _count: "desc" } }, { posts: { _count: "desc" } }, { reviews: { _count: "desc" } }],
    take,
    select: { id: true, name: true, username: true, image: true, bio: true, _count: { select: { followers: true } } },
  });
}
