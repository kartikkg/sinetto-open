import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { ensureShow } from "@/lib/db/ensure-content";
import { errorResponse, parseTmdbId } from "@/lib/api/http";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const show = await ensureShow(parseTmdbId((await params).id));
    await prisma.watchlistItem.upsert({
      where: { userId_showId: { userId: session.user.id, showId: show.id } },
      create: { userId: session.user.id, showId: show.id },
      update: {},
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Show watchlist add");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const externalId = parseTmdbId((await params).id);
    const show = await prisma.tVShow.findFirst({ where: { externalId, externalSource: "tmdb" } });
    if (show) {
      await prisma.watchlistItem.deleteMany({ where: { userId: session.user.id, showId: show.id } });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Show watchlist remove");
  }
}
