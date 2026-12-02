import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse } from "@/lib/api/http";
import { rateLimit } from "@/lib/api/rate-limit";
import { getBlockedIds, requireMember } from "@/lib/social/viewer";

/**
 * Members whose username starts with `q`, for @mention suggestions while
 * writing. People you follow come first.
 */
export async function GET(req: NextRequest) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  if (!rateLimit(`suggest:${viewer.id}`, 240, 60_000).ok) return NextResponse.json({ users: [] });
  const q = (req.nextUrl.searchParams.get("q") ?? "").toLowerCase().replace(/^@/, "");
  if (!/^[a-z0-9_.]{1,30}$/.test(q)) return NextResponse.json({ users: [] });
  try {
    const blocked = [...(await getBlockedIds(viewer.id))];
    const where = { username: { startsWith: q }, suspendedAt: null, id: { notIn: [...blocked, viewer.id] } };
    const select = { username: true, name: true, image: true } as const;
    const followed = await prisma.user.findMany({
      where: { ...where, followers: { some: { followerId: viewer.id } } },
      select,
      take: 6,
      orderBy: { username: "asc" },
    });
    const others =
      followed.length < 6
        ? await prisma.user.findMany({
            where: { ...where, username: { startsWith: q, notIn: followed.map((u) => u.username!) } },
            select,
            take: 6 - followed.length,
            orderBy: { followers: { _count: "desc" } },
          })
        : [];
    return NextResponse.json({ users: [...followed, ...others] });
  } catch (err) {
    return errorResponse(err, "Suggest users");
  }
}
