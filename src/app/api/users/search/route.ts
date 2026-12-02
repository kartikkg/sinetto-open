import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { clientIp, rateLimit } from "@/lib/api/rate-limit";
import { getBlockedIds, getViewer } from "@/lib/social/viewer";

/**
 * People with a username whose handle starts with, or whose name contains,
 * the query. Suspended people and anyone across a block are left out.
 */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().replace(/^@/, "");
  if (q.length < 2 || q.length > 50) return NextResponse.json({ users: [] });
  if (!rateLimit(`user-search:${clientIp(req.headers)}`, 120, 60_000).ok) {
    return NextResponse.json({ error: "Too many searches" }, { status: 429 });
  }

  const viewer = await getViewer();
  const blocked = viewer ? [...(await getBlockedIds(viewer.id))] : [];
  const users = await prisma.user.findMany({
    where: {
      username: { not: null },
      suspendedAt: null,
      id: { notIn: blocked },
      OR: [{ username: { startsWith: q.toLowerCase() } }, { name: { contains: q } }],
    },
    select: { id: true, username: true, name: true, image: true, _count: { select: { followers: true } } },
    orderBy: { followers: { _count: "desc" } },
    take: 8,
  });

  return NextResponse.json({
    users: users.map((u) => ({ username: u.username, name: u.name, image: u.image, followers: u._count.followers })),
  });
}
