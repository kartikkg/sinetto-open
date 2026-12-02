import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { ensureMovie, ensureShow } from "@/lib/db/ensure-content";
import { getEntertainmentProvider } from "@/lib/providers";
import { errorResponse, parseTmdbId, readJson } from "@/lib/api/http";
import { getViewer, requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

const noteSchema = z.object({ body: z.string().max(4000, "Keep notes to 4000 characters") });

async function stored(kind: "movie" | "show", externalId: string) {
  const where = { externalId, externalSource: "tmdb" };
  return kind === "movie"
    ? prisma.movie.findFirst({ where, select: { id: true } })
    : prisma.tVShow.findFirst({ where, select: { id: true } });
}

/**
 * A private note on a film or series. GET also reports film rewatches,
 * so the title page's extras load in one request. Only the author ever reads
 * a note; nothing here is public.
 */
export function noteRoute(kind: "movie" | "show") {
  async function GET(_req: NextRequest, { params }: Ctx) {
    const viewer = await getViewer();
    if (!viewer) return NextResponse.json({ note: null, rewatches: 0, watched: false });
    try {
      const title = await stored(kind, parseTmdbId((await params).id));
      const key = kind === "movie" ? { movieId: title?.id } : { showId: title?.id };
      const [note, userMovie, showRewatches] = title
        ? await Promise.all([
            prisma.privateNote.findFirst({ where: { userId: viewer.id, ...key }, select: { body: true, updatedAt: true } }),
            kind === "movie" ? prisma.userMovie.findUnique({ where: { userId_movieId: { userId: viewer.id, movieId: title.id } }, select: { status: true, rewatchCount: true } }) : null,
            kind === "show" ? prisma.rewatch.count({ where: { userId: viewer.id, showId: title.id } }) : 0,
          ])
        : [null, null, 0];
      return NextResponse.json({
        note: note?.body ?? null,
        noteUpdatedAt: note?.updatedAt ?? null,
        rewatches: kind === "movie" ? (userMovie?.rewatchCount ?? 0) : showRewatches,
        watched: userMovie?.status === "COMPLETED",
      });
    } catch (err) {
      return errorResponse(err, "Title extras read");
    }
  }

  /** Saves the note; an empty one deletes it. */
  async function PUT(req: NextRequest, { params }: Ctx) {
    const { viewer, error } = await requireUser();
    if (error) return error;
    try {
      const externalId = parseTmdbId((await params).id);
      const parsed = noteSchema.safeParse(await readJson(req));
      if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid note" }, { status: 400 });
      const body = parsed.data.body.trim();
      const title = kind === "movie" ? await ensureMovie(externalId) : await ensureShow(externalId);
      const key = kind === "movie" ? { movieId: title.id } : { showId: title.id };

      if (!body) {
        await prisma.privateNote.deleteMany({ where: { userId: viewer.id, ...key } });
        return NextResponse.json({ note: null });
      }
      const existing = await prisma.privateNote.findFirst({ where: { userId: viewer.id, ...key }, select: { id: true } });
      const note = existing
        ? await prisma.privateNote.update({ where: { id: existing.id }, data: { body } })
        : await prisma.privateNote.create({ data: { userId: viewer.id, ...key, body } });
      return NextResponse.json({ note: note.body, noteUpdatedAt: note.updatedAt });
    } catch (err) {
      return errorResponse(err, "Private note save");
    }
  }

  return { GET, PUT };
}

/**
 * Seasons someone has finished (every aired episode watched), and whether
 * that's the whole series: every season that has started airing, by TMDB's
 * list. Those are what they can log a rewatch of.
 */
export async function finishedSeasons(userId: string, show: { id: string; externalId: string; numberOfSeasons: number | null }) {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const airedSeasons = getEntertainmentProvider()
    .getShow(show.externalId)
    .then((d) => d.seasons.filter((s) => s.episodeCount > 0 && !!s.airDate && s.airDate <= today).map((s) => s.seasonNumber))
    .catch(() => null);
  const seasons = await prisma.season.findMany({
    where: { showId: show.id, seasonNumber: { gt: 0 } },
    orderBy: { seasonNumber: "asc" },
    select: {
      seasonNumber: true,
      name: true,
      episodes: {
        where: { airDate: { lte: now } },
        select: { episodeProgress: { where: { userId, watched: true }, select: { id: true } } },
      },
    },
  });
  const finished = seasons.filter((s) => s.episodes.length > 0 && s.episodes.every((e) => e.episodeProgress.length > 0));
  const done = new Set(finished.map((s) => s.seasonNumber));
  // Seasons never opened here aren't stored, so TMDB says which have aired; without it, fall back on the season count.
  const aired = await airedSeasons;
  const series = finished.length > 0 && (aired ? aired.every((n) => done.has(n)) : finished.length >= (show.numberOfSeasons ?? seasons.length));
  return { seasons: finished.map((s) => ({ number: s.seasonNumber, name: s.name || `Season ${s.seasonNumber}` })), series };
}

const showRewatchSchema = z.object({ season: z.number().int().min(1).max(500).nullable() });

/** Rewatching a season or a whole series. GET lists what can be logged. */
export function showRewatchRoute() {
  const storedShow = (externalId: string) =>
    prisma.tVShow.findFirst({ where: { externalId, externalSource: "tmdb" }, select: { id: true, externalId: true, numberOfSeasons: true } });
  const count = (userId: string, showId: string) => prisma.rewatch.count({ where: { userId, showId } });

  async function GET(_req: NextRequest, { params }: Ctx) {
    const viewer = await getViewer();
    if (!viewer) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
    try {
      const show = await storedShow(parseTmdbId((await params).id));
      if (!show) return NextResponse.json({ seasons: [], series: false, rewatches: 0 });
      const [finished, rewatches] = await Promise.all([finishedSeasons(viewer.id, show), count(viewer.id, show.id)]);
      return NextResponse.json({ ...finished, rewatches });
    } catch (err) {
      return errorResponse(err, "Series rewatch options");
    }
  }

  async function POST(req: NextRequest, { params }: Ctx) {
    const { viewer, error } = await requireUser();
    if (error) return error;
    try {
      const parsed = showRewatchSchema.safeParse(await readJson(req));
      if (!parsed.success) return NextResponse.json({ error: "Choose a season, or the whole series" }, { status: 400 });
      const show = await storedShow(parseTmdbId((await params).id));
      const finished = show ? await finishedSeasons(viewer.id, show) : null;
      const season = parsed.data.season;
      const allowed = finished && (season === null ? finished.series : finished.seasons.some((s) => s.number === season));
      if (!show || !allowed) {
        return NextResponse.json({ error: season === null ? "Finish the series first, then log rewatches" : "Finish that season first, then log rewatches" }, { status: 400 });
      }
      await prisma.rewatch.create({ data: { userId: viewer.id, showId: show.id, seasonNumber: season } });
      return NextResponse.json({ rewatches: await count(viewer.id, show.id) });
    } catch (err) {
      return errorResponse(err, "Log series rewatch");
    }
  }

  async function DELETE(_req: NextRequest, { params }: Ctx) {
    const { viewer, error } = await requireUser();
    if (error) return error;
    try {
      const show = await storedShow(parseTmdbId((await params).id));
      const latest = show ? await prisma.rewatch.findFirst({ where: { userId: viewer.id, showId: show.id }, orderBy: { watchedAt: "desc" } }) : null;
      if (!show || !latest) return NextResponse.json({ rewatches: 0 });
      await prisma.rewatch.delete({ where: { id: latest.id } });
      return NextResponse.json({ rewatches: await count(viewer.id, show.id) });
    } catch (err) {
      return errorResponse(err, "Remove series rewatch");
    }
  }

  return { GET, POST, DELETE };
}

/** Logs watching a film again, or takes the latest rewatch back. */
export function rewatchRoute() {
  async function POST(_req: NextRequest, { params }: Ctx) {
    const { viewer, error } = await requireUser();
    if (error) return error;
    try {
      const movie = await stored("movie", parseTmdbId((await params).id));
      const userMovie = movie ? await prisma.userMovie.findUnique({ where: { userId_movieId: { userId: viewer.id, movieId: movie.id } } }) : null;
      if (!movie || userMovie?.status !== "COMPLETED") {
        return NextResponse.json({ error: "Mark it watched first, then log rewatches" }, { status: 400 });
      }
      const [, updated] = await prisma.$transaction([
        prisma.rewatch.create({ data: { userId: viewer.id, movieId: movie.id } }),
        prisma.userMovie.update({ where: { id: userMovie.id }, data: { rewatchCount: { increment: 1 } }, select: { rewatchCount: true } }),
      ]);
      return NextResponse.json({ rewatches: updated.rewatchCount });
    } catch (err) {
      return errorResponse(err, "Log rewatch");
    }
  }

  async function DELETE(_req: NextRequest, { params }: Ctx) {
    const { viewer, error } = await requireUser();
    if (error) return error;
    try {
      const movie = await stored("movie", parseTmdbId((await params).id));
      const latest = movie ? await prisma.rewatch.findFirst({ where: { userId: viewer.id, movieId: movie.id }, orderBy: { watchedAt: "desc" } }) : null;
      if (!movie || !latest) return NextResponse.json({ rewatches: 0 });
      const [, updated] = await prisma.$transaction([
        prisma.rewatch.delete({ where: { id: latest.id } }),
        prisma.userMovie.update({
          where: { userId_movieId: { userId: viewer.id, movieId: movie.id } },
          data: { rewatchCount: { decrement: 1 } },
          select: { rewatchCount: true },
        }),
      ]);
      return NextResponse.json({ rewatches: Math.max(0, updated.rewatchCount) });
    } catch (err) {
      return errorResponse(err, "Remove rewatch");
    }
  }

  return { POST, DELETE };
}
