import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { ensureMovie, ensureShow } from "@/lib/db/ensure-content";
import { errorResponse, parseTmdbId, readJson } from "@/lib/api/http";
import * as activity from "@/lib/social/activity";

/** Out of 10, in whole points: shown as five stars with halves. */
const bodySchema = z.object({ value: z.number().int().min(1).max(10) });

type Ctx = { params: Promise<{ id: string }> };

/** POST sets the signed-in user's rating for a film or show; DELETE removes it. */
export function ratingRoute(kind: "movie" | "show") {
  const label = kind === "movie" ? "Movie" : "Show";

  async function POST(req: NextRequest, { params }: Ctx) {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    try {
      const externalId = parseTmdbId((await params).id);
      const parsed = bodySchema.safeParse(await readJson(req));
      if (!parsed.success) return NextResponse.json({ error: "Rating must be a whole number from 1 to 10" }, { status: 400 });
      const { value } = parsed.data;

      if (kind === "movie") {
        const movie = await ensureMovie(externalId);
        await prisma.rating.upsert({
          where: { userId_movieId: { userId, movieId: movie.id } },
          create: { userId, movieId: movie.id, value },
          update: { value },
        });
        await activity.rated(userId, { movieId: movie.id }, value);
      } else {
        const show = await ensureShow(externalId);
        await prisma.rating.upsert({
          where: { userId_showId: { userId, showId: show.id } },
          create: { userId, showId: show.id, value },
          update: { value },
        });
        await activity.rated(userId, { showId: show.id }, value);
      }
      return NextResponse.json({ rating: value });
    } catch (err) {
      return errorResponse(err, `${label} rating`);
    }
  }

  async function DELETE(_req: NextRequest, { params }: Ctx) {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    try {
      const where = { externalId: parseTmdbId((await params).id), externalSource: "tmdb" };
      if (kind === "movie") {
        const movie = await prisma.movie.findFirst({ where, select: { id: true } });
        if (movie) {
          await prisma.rating.deleteMany({ where: { userId, movieId: movie.id } });
          await activity.rated(userId, { movieId: movie.id }, null);
        }
      } else {
        const show = await prisma.tVShow.findFirst({ where, select: { id: true } });
        if (show) {
          await prisma.rating.deleteMany({ where: { userId, showId: show.id } });
          await activity.rated(userId, { showId: show.id }, null);
        }
      }
      return NextResponse.json({ rating: null });
    } catch (err) {
      return errorResponse(err, `${label} rating removal`);
    }
  }

  return { POST, DELETE };
}
