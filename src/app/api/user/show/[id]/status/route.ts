import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { ensureShow } from "@/lib/db/ensure-content";
import { errorResponse, parseTmdbId, readJson } from "@/lib/api/http";
import { completeShow, undoCompletion } from "@/lib/tracking/complete-show";
import { z } from "zod";

const statusSchema = z.object({
  status: z.enum(["WATCHLIST", "WATCHING", "COMPLETED", "DROPPED", "PAUSED"]).nullable(),
});

type Ctx = { params: Promise<{ id: string }> };

const EMPTY = { status: null, rating: null, isFavorite: false, inWatchlist: false };

async function snapshot(userId: string, showId: string) {
  const key = { userId_showId: { userId, showId } };
  const [userShow, rating, favorite, watchlistItem] = await Promise.all([
    prisma.userShow.findUnique({ where: key }),
    prisma.rating.findUnique({ where: key }),
    prisma.favorite.findUnique({ where: key }),
    prisma.watchlistItem.findUnique({ where: key }),
  ]);
  return {
    status: userShow?.status ?? null,
    rating: rating?.value ?? null,
    isFavorite: !!favorite,
    inWatchlist: !!watchlistItem,
  };
}

export async function GET(_req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json(EMPTY);

  try {
    const externalId = parseTmdbId((await params).id);
    const show = await prisma.tVShow.findFirst({ where: { externalId, externalSource: "tmdb" } });
    if (!show) return NextResponse.json(EMPTY);
    return NextResponse.json(await snapshot(session.user.id, show.id));
  } catch (err) {
    return errorResponse(err, "Show status read");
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
    const show = await ensureShow(externalId);
    const now = new Date();
    const key = { userId_showId: { userId, showId: show.id } };
    const before = await prisma.userShow.findUnique({ where: key, select: { status: true, completedAt: true } });
    const wasCompleted = before?.status === "COMPLETED";
    // Kept while the show stays completed: it's how undoCompletion finds the episodes.
    const completedAt = status === "COMPLETED" ? (wasCompleted ? (before.completedAt ?? now) : now) : null;

    // History for shows comes from episodes marked watched, so "Completed"
    // marks the rest of the aired episodes, and taking it off unmarks those
    // again. The episodes go first: marking one puts an on-hold show back to
    // watching, which the status below then overrides.
    if (wasCompleted && status !== "COMPLETED" && before.completedAt) {
      await undoCompletion(userId, show.id, before.completedAt);
    }
    if (status === "COMPLETED" && !wasCompleted) {
      await completeShow(userId, show, now);
    }

    if (status === null) {
      await prisma.userShow.deleteMany({ where: { userId, showId: show.id } });
    } else {
      await prisma.userShow.upsert({
        where: key,
        create: {
          userId,
          showId: show.id,
          status,
          startedAt: status === "WATCHING" ? now : null,
          completedAt,
        },
        update: {
          status,
          startedAt: status === "WATCHING" ? now : undefined,
          completedAt,
        },
      });
    }

    return NextResponse.json(await snapshot(userId, show.id));
  } catch (err) {
    return errorResponse(err, "Show status update");
  }
}
