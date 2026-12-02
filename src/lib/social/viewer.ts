import { cache } from "react";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";

export interface Viewer {
  id: string;
  name: string | null;
  username: string | null;
  isAdmin: boolean;
  suspended: boolean;
}

/** Moderators, by email: ADMIN_EMAILS="you@example.com,other@example.com". */
function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

/** The signed-in person, read fresh from the database (usernames and suspensions change). Once per render. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, username: true, suspendedAt: true },
  });
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    isAdmin: adminEmails().has(user.email.toLowerCase()),
    suspended: !!user.suspendedAt,
  };
});

/** Everyone the user has blocked or been blocked by: neither side sees the other. Once per render. */
export const getBlockedIds = cache(async (userId: string): Promise<Set<string>> => {
  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)));
});

export async function isBlockedBetween(a: string, b: string): Promise<boolean> {
  return !!(await prisma.block.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { blockerId: true },
  }));
}

export type MemberResult = { viewer: Viewer; error?: never } | { viewer?: never; error: NextResponse };

/**
 * For actions that put something in public or involve other people (reviews,
 * comments, likes, follows): signed in, with a username, not suspended.
 */
export async function requireMember(): Promise<MemberResult> {
  const viewer = await getViewer();
  if (!viewer) return { error: NextResponse.json({ error: "Sign in first" }, { status: 401 }) };
  if (viewer.suspended) {
    return { error: NextResponse.json({ error: "Your account is suspended", code: "SUSPENDED" }, { status: 403 }) };
  }
  if (!viewer.username) {
    return {
      error: NextResponse.json({ error: "Choose a username to join the community first", code: "NO_USERNAME" }, { status: 403 }),
    };
  }
  return { viewer };
}

/** Signed in and not suspended; a username isn't needed (private lists). */
export async function requireUser(): Promise<MemberResult> {
  const viewer = await getViewer();
  if (!viewer) return { error: NextResponse.json({ error: "Sign in first" }, { status: 401 }) };
  if (viewer.suspended) {
    return { error: NextResponse.json({ error: "Your account is suspended", code: "SUSPENDED" }, { status: 403 }) };
  }
  return { viewer };
}
