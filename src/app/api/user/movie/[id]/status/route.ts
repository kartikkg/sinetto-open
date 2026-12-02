import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { ensureMovie } from "@/lib/db/ensure-content";
import { errorResponse, parseTmdbId, readJson } from "@/lib/api/http";
import * as activity from "@/lib/social/activity";
import { z } from "zod";

const statusSchema = z.object({
  status: z.enum(["WATCHLIST", "WATCHING", "COMPLETED", "DROPPED", "PAUSED"]).nullable(),
});

type Ctx = { params: Promise<{ id: string }> };

const EMPTY = { status: null, rating: null, isFavorite: false, inWatchlist: false };

async function snapshot(userId: string, movieId: string) {
  const key = { userId_movieId: { userId, movieId } };
  const [userMovie, rating, favorite, watchlistItem] = await Promise.all([
    prisma.userMovie.findUnique({ where: key }),
    prisma.rating.findUnique({ where: key }),
    prisma.favorite.findUnique({ where: key }),
    prisma.watchlistItem.findUnique({ where: key }),
  ]);
  return {
    status: userMovie?.status ?? null,
    rating: rating?.value ?? null,
    isFavorite: !!favorite,
    inWatchlist: !!watchlistItem,
  };
}

export async function GET(_req: NextRequest, { params }: Ctx) {
  const session = await auth();
  // Guests get empty defaults so the page can render the same controls.
  if (!session?.user?.id) return NextResponse.json(EMPTY);

  try {
    const externalId = parseTmdbId((await params).id);
    const movie = await prisma.movie.findFirst({ where: { externalId, externalSource: "tmdb" } });
    if (!movie) return NextResponse.json(EMPTY);
    return NextResponse.json(await snapshot(session.user.id, movie.id));
  } catch (err) {
    return errorResponse(err, "Movie status read");
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const externalId = parseTmdbId((await params).id);
    const parsed = statusSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid status" }, { status: 400 });

    const userId = session.user.id;
    const { status } = parsed.data;
    const movie = await ensureMovie(externalId);
    const now = new Date();

    // History only ever holds one entry per film: created when it's marked
    // watched, removed when it no longer is — same as episodes.
    const history =
      status === "COMPLETED"
        ? prisma.watchHistory.upsert({
            where: { userId_movieId: { userId, movieId: movie.id } },
            create: { userId, movieId: movie.id, watchedAt: now },
            update: {},
          })
        : prisma.watchHistory.deleteMany({ where: { userId, movieId: movie.id } });

    const userMovie =
      status === null
        ? prisma.userMovie.deleteMany({ where: { userId, movieId: movie.id } })
        : prisma.userMovie.upsert({
            where: { userId_movieId: { userId, movieId: movie.id } },
            create: { userId, movieId: movie.id, status, watchedAt: status === "COMPLETED" ? now : null },
            update: { status, watchedAt: status === "COMPLETED" ? now : null },
          });

    await prisma.$transaction([userMovie, history]);
    await activity.movieWatched(userId, movie.id, status === "COMPLETED");
    return NextResponse.json(await snapshot(userId, movie.id));
  } catch (err) {
    return errorResponse(err, "Movie status update");
  }
}
