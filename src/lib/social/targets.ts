import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { PUBLIC_USER_SELECT, profileVisibility } from "./access";
import type { Viewer } from "./viewer";

type PublicUser = NonNullable<Awaited<ReturnType<typeof findPublicUser>>>;

type TargetResult =
  | { error: NextResponse; user?: never; blockedByViewer?: never }
  | { error?: never; user: PublicUser; blockedByViewer: boolean };

function findPublicUser(username: string) {
  return prisma.user.findUnique({ where: { username }, select: PUBLIC_USER_SELECT });
}

/**
 * The person at /u/[username] for an action by `viewer`, or a 404 response
 * when the viewer can't see them (unknown, suspended, or blocked the viewer).
 * The viewer's own block doesn't hide them here, so they can still unblock.
 */
export async function findTargetUser(viewer: Viewer, rawUsername: string): Promise<TargetResult> {
  const user = await findPublicUser(decodeURIComponent(rawUsername).toLowerCase());
  const notFound = { error: NextResponse.json({ error: "User not found" }, { status: 404 }) };
  if (!user) return notFound;
  const visibility = await profileVisibility(viewer, user);
  if (visibility === "unavailable") return notFound;
  return { user, blockedByViewer: visibility === "blocked-by-viewer" };
}
