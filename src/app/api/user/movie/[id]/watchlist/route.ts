import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { ensureMovie } from "@/lib/db/ensure-content";
import { errorResponse, parseTmdbId } from "@/lib/api/http";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const movie = await ensureMovie(parseTmdbId((await params).id));
    await prisma.watchlistItem.upsert({
      where: { userId_movieId: { userId: session.user.id, movieId: movie.id } },
      create: { userId: session.user.id, movieId: movie.id },
      update: {},
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Movie watchlist add");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const externalId = parseTmdbId((await params).id);
    const movie = await prisma.movie.findFirst({ where: { externalId, externalSource: "tmdb" } });
    if (movie) {
      await prisma.watchlistItem.deleteMany({ where: { userId: session.user.id, movieId: movie.id } });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Movie watchlist remove");
  }
}
