import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { ensureMovie, ensureShow, resolveEpisodes } from "@/lib/db/ensure-content";
import { setEpisodesWatched } from "@/lib/db/episode-progress";
import { errorResponse, HttpError, readJson } from "@/lib/api/http";
import { ProviderError } from "@/lib/providers/errors";

const TMDB_ID = "[1-9]\\d{0,9}";
const titleKey = z.string().regex(new RegExp(`^(movie|tv):${TMDB_ID}$`));
const movieKey = z.string().regex(new RegExp(`^movie:${TMDB_ID}$`));
const showKey = z.string().regex(new RegExp(`^tv:${TMDB_ID}$`));
const episodeKey = z.string().regex(/^\d{1,4}:[1-9]\d{0,4}$/);

const bodySchema = z.object({
  watchlist: z.array(titleKey).max(1000).default([]),
  watchedMovies: z.array(movieKey).max(2000).default([]),
  episodes: z
    .record(showKey, z.array(episodeKey).max(5000))
    .refine((r) => Object.keys(r).length <= 500, "Too many shows")
    .default({}),
});

/** Titles handled at once; most are already stored, the rest need a TMDB call. */
const CONCURRENCY = 4;

/** Runs `task` over `items` a few at a time; returns how many were skipped. Other errors propagate. */
async function inBatches<T>(items: T[], task: (item: T) => Promise<boolean>): Promise<number> {
  let skipped = 0;
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    const results = await Promise.all(items.slice(i, i + CONCURRENCY).map(task));
    skipped += results.filter((ok) => !ok).length;
  }
  return skipped;
}

/**
 * Adds what someone tracked on this device while signed out to their account.
 *
 * Signed-out tracking lives in the browser, and the app tells people to create
 * an account to keep it. Without this, signing up showed the new, empty
 * account instead. Everything is merged: nothing already in the account is
 * removed or changed, and episodes already marked keep their original date.
 *
 * Titles TMDB doesn't know are skipped. A TMDB outage fails the request (502)
 * so the device keeps its data and tries again later.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    const { watchlist, watchedMovies, episodes } = parsed.data;

    // Only "doesn't exist" is skippable; anything else (TMDB down) aborts.
    const skippable = (err: unknown) =>
      (err instanceof HttpError && err.status === 404) || (err instanceof ProviderError && err.status === 404);
    const attempt = (fn: () => Promise<void>) => async () => {
      try {
        await fn();
        return true;
      } catch (err) {
        if (skippable(err)) return false;
        throw err;
      }
    };

    let skipped = 0;

    skipped += await inBatches([...new Set(watchlist)], (key) => {
      const [kind, id] = key.split(":");
      return attempt(async () => {
        if (kind === "movie") {
          const movie = await ensureMovie(id);
          await prisma.watchlistItem.upsert({
            where: { userId_movieId: { userId, movieId: movie.id } },
            create: { userId, movieId: movie.id },
            update: {},
          });
        } else {
          const show = await ensureShow(id);
          await prisma.watchlistItem.upsert({
            where: { userId_showId: { userId, showId: show.id } },
            create: { userId, showId: show.id },
            update: {},
          });
        }
      })();
    });

    skipped += await inBatches([...new Set(watchedMovies)], (key) =>
      attempt(async () => {
        const movie = await ensureMovie(key.split(":")[1]);
        const existing = await prisma.userMovie.findUnique({ where: { userId_movieId: { userId, movieId: movie.id } } });
        if (existing?.status === "COMPLETED") return;
        const now = new Date();
        await prisma.$transaction([
          prisma.userMovie.upsert({
            where: { userId_movieId: { userId, movieId: movie.id } },
            create: { userId, movieId: movie.id, status: "COMPLETED", watchedAt: now },
            update: { status: "COMPLETED", watchedAt: now },
          }),
          prisma.watchHistory.upsert({
            where: { userId_movieId: { userId, movieId: movie.id } },
            create: { userId, movieId: movie.id, watchedAt: now },
            update: {},
          }),
        ]);
      })()
    );

    let episodeCount = 0;
    skipped += await inBatches(Object.entries(episodes), ([key, list]) =>
      attempt(async () => {
        let wanted = [...new Set(list)].map((e) => {
          const [season, episode] = e.split(":").map(Number);
          return { season, episode };
        });
        if (wanted.length === 0) return;

        let resolved;
        try {
          resolved = await resolveEpisodes(key.split(":")[1], wanted);
        } catch (err) {
          // Drop episodes TMDB no longer lists and keep the rest.
          const missing = err instanceof HttpError && err.status === 404
            ? (err.details as { missing?: Array<{ season: number; episode: number }> } | undefined)?.missing
            : undefined;
          if (!missing?.length) throw err;
          const gone = new Set(missing.map((m) => `${m.season}:${m.episode}`));
          wanted = wanted.filter((w) => !gone.has(`${w.season}:${w.episode}`));
          if (wanted.length === 0) return;
          resolved = await resolveEpisodes(key.split(":")[1], wanted);
        }

        // Episodes already marked in the account keep their original date.
        const already = new Set(
          (
            await prisma.episodeProgress.findMany({
              where: { userId, showId: resolved.show.id, watched: true },
              select: { episodeId: true },
            })
          ).map((p) => p.episodeId)
        );
        const fresh = resolved.episodes.filter((e) => !already.has(e.id));
        await setEpisodesWatched(userId, resolved.show.id, fresh, true);
        episodeCount += fresh.length;
      })()
    );

    return NextResponse.json({ success: true, episodes: episodeCount, skipped });
  } catch (err) {
    return errorResponse(err, "Import device tracking");
  }
}
