import { prisma } from "@/lib/db/client";
import { getBlockedIds, type Viewer } from "./viewer";

/** The parts of a user any page may show publicly. Never email. */
export const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  username: true,
  image: true,
  bio: true,
  activityPublic: true,
  watchlistPublic: true,
  suspendedAt: true,
  createdAt: true,
} as const;

export type ProfileVisibility =
  /** Show the profile. */
  | "visible"
  /** The viewer blocked them: show only an unblock option. */
  | "blocked-by-viewer"
  /** No such profile as far as the viewer can tell (no username, suspended, or they blocked the viewer). */
  | "unavailable";

export async function profileVisibility(
  viewer: Viewer | null,
  user: { id: string; username: string | null; suspendedAt: Date | null }
): Promise<ProfileVisibility> {
  if (viewer?.id === user.id) return "visible";
  if (!user.username) return "unavailable";
  if (user.suspendedAt && !viewer?.isAdmin) return "unavailable";
  if (viewer && (await getBlockedIds(viewer.id)).has(user.id)) {
    const byViewer = await prisma.block.findUnique({
      where: { blockerId_blockedId: { blockerId: viewer.id, blockedId: user.id } },
      select: { blockerId: true },
    });
    return byViewer ? "blocked-by-viewer" : "unavailable";
  }
  return "visible";
}

/** Watched titles, progress and ratings: public unless the person turned that off. */
export function canSeeActivity(viewer: Viewer | null, user: { id: string; activityPublic: boolean }) {
  return viewer?.id === user.id || user.activityPublic || !!viewer?.isAdmin;
}

export function canSeeWatchlist(viewer: Viewer | null, user: { id: string; watchlistPublic: boolean }) {
  return viewer?.id === user.id || user.watchlistPublic || !!viewer?.isAdmin;
}

export async function loadListWithAccess(listId: string, viewer: Viewer | null) {
  const list = await prisma.list.findUnique({
    where: { id: listId },
    include: {
      owner: { select: PUBLIC_USER_SELECT },
      collaborators: { include: { user: { select: PUBLIC_USER_SELECT } }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!list) return null;

  const own = viewer?.id === list.ownerId;
  const membership = viewer ? list.collaborators.find((c) => c.userId === viewer.id) : undefined;
  const edit = own || membership?.status === "ACCEPTED";
  const invited = membership?.status === "INVITED";

  let view = own || edit || invited || !!viewer?.isAdmin;
  if (!view && list.visibility === "PUBLIC" && list.owner.username && !list.owner.suspendedAt) {
    view = !(viewer && (await getBlockedIds(viewer.id)).has(list.ownerId));
  }

  return { list, access: { own, edit, invited, view } };
}

export type ListWithAccess = NonNullable<Awaited<ReturnType<typeof loadListWithAccess>>>;
