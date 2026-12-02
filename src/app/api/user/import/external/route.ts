import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { ensureMovie, ensureShow, resolveEpisodes } from "@/lib/db/ensure-content";
import { setEpisodesWatched } from "@/lib/db/episode-progress";
import { errorResponse, HttpError, readJson } from "@/lib/api/http";
import { rateLimit } from "@/lib/api/rate-limit";
import { requireUser } from "@/lib/social/viewer";
import { inBatches, matchTitle } from "@/lib/title-match";

/**
 * Imports from other apps (TV Time, Letterboxd). The browser reads the export
 * files and sends what it found here in batches; this matches each title to
 * TMDB and records it. Free for everyone.
 *
 * Merges, never overwrites: anything already in the account stays as it is,
 * including ratings and watch dates. Imports don't post to followers' feeds,
 * or a whole history would flood them. Titles that can't be matched are sent
 * back so the person knows exactly what's missing.
 */

const title = z.string().trim().min(1).max(300);
const year = z.number().int().min(1870).max(2100).optional();
// Exports write dates every which way ("2019-05-12", "2019-05-12 18:23:11", ISO); read leniently below.
const when = z.string().max(40).optional();

const itemSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("film"), title, year, watchedAt: when, rating: z.number().int().min(1).max(10).optional(), rewatch: z.boolean().optional() }),
  z.object({ type: z.literal("watchlist"), title, year, kind: z.enum(["movie", "tv"]).optional() }),
  z.object({
    type: z.literal("episodes"),
    show: title,
    year,
    episodes: z.array(z.object({ season: z.number().int().min(0).max(9999), episode: z.number().int().min(1).max(99999), watchedAt: when })).max(5000),
  }),
]);
const bodySchema = z.object({ source: z.enum(["tvtime", "letterboxd"]), items: z.array(itemSchema).min(1).max(100) });
type Item = z.infer<typeof itemSchema>;

/** A date from an export, or undefined when it's missing, unreadable, or in the future. Bare dates count as midday UTC. */
const toDate = (value: string | undefined) => {
  if (!value) return undefined;
  const v = value.trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(v)
    ? `${v}T12:00:00Z`
    : /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(v)
      ? `${v.replace(" ", "T")}Z`
      : v;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 86_400_000 || d.getUTCFullYear() < 1900 ? undefined : d;
};

export async function POST(req: NextRequest) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  // Each title can mean TMDB calls; a big library is a few hundred batches.
  if (!rateLimit(`import-external:${viewer.id}`, 400, 60 * 60_000).ok) {
    return NextResponse.json({ error: "That's a lot of importing for one hour. Try the rest a bit later." }, { status: 429 });
  }
  const userId = viewer.id;

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Those files didn't read as expected" }, { status: 400 });

    const counts = { films: 0, episodes: 0, watchlist: 0, ratings: 0, rewatches: 0 };
    const unmatched: string[] = [];
    const label = (i: Item) => {
      const name = i.type === "episodes" ? i.show : i.title;
      return i.year ? `${name} (${i.year})` : name;
    };

    await inBatches(parsed.data.items, 4, async (item) => {
      try {
        if (item.type === "film") {
          const match = await matchTitle({ title: item.title, year: item.year, kind: "movie" });
          if (!match) return void unmatched.push(label(item));
          const movie = await ensureMovie(match.id);
          const watchedAt = toDate(item.watchedAt) ?? new Date();
          const existing = await prisma.userMovie.findUnique({ where: { userId_movieId: { userId, movieId: movie.id } } });

          if (existing?.status === "COMPLETED") {
            if (item.rewatch) {
              await prisma.$transaction([
                prisma.rewatch.create({ data: { userId, movieId: movie.id, watchedAt } }),
                prisma.userMovie.update({ where: { id: existing.id }, data: { rewatchCount: { increment: 1 } } }),
              ]);
              counts.rewatches++;
            }
          } else {
            await prisma.$transaction([
              prisma.userMovie.upsert({
                where: { userId_movieId: { userId, movieId: movie.id } },
                create: { userId, movieId: movie.id, status: "COMPLETED", watchedAt },
                update: { status: "COMPLETED", watchedAt },
              }),
              prisma.watchHistory.upsert({ where: { userId_movieId: { userId, movieId: movie.id } }, create: { userId, movieId: movie.id, watchedAt }, update: {} }),
            ]);
            counts.films++;
          }
          // A rating already given in Sinetto is never replaced by an imported one.
          if (item.rating) {
            const had = await prisma.rating.findUnique({ where: { userId_movieId: { userId, movieId: movie.id } }, select: { id: true } });
            if (!had) {
              await prisma.rating.create({ data: { userId, movieId: movie.id, value: item.rating } });
              counts.ratings++;
            }
          }
        } else if (item.type === "watchlist") {
          const match = await matchTitle({ title: item.title, year: item.year, kind: item.kind });
          if (!match) return void unmatched.push(label(item));
          if (match.kind === "movie") {
            const movie = await ensureMovie(match.id);
            const watched = await prisma.userMovie.findFirst({ where: { userId, movieId: movie.id, status: "COMPLETED" }, select: { id: true } });
            if (watched) return;
            await prisma.watchlistItem.upsert({ where: { userId_movieId: { userId, movieId: movie.id } }, create: { userId, movieId: movie.id }, update: {} });
          } else {
            const show = await ensureShow(match.id);
            await prisma.watchlistItem.upsert({ where: { userId_showId: { userId, showId: show.id } }, create: { userId, showId: show.id }, update: {} });
          }
          counts.watchlist++;
        } else {
          const match = await matchTitle({ title: item.show, year: item.year, kind: "tv" });
          if (!match) return void unmatched.push(label(item));
          const dates = new Map(item.episodes.map((e) => [`${e.season}:${e.episode}`, toDate(e.watchedAt)]));
          let wanted = [...new Set(item.episodes.map((e) => `${e.season}:${e.episode}`))].map((k) => {
            const [season, episode] = k.split(":").map(Number);
            return { season, episode };
          });
          let resolved;
          try {
            resolved = await resolveEpisodes(match.id, wanted);
          } catch (err) {
            // Episodes TMDB doesn't list (renumbered specials, say) are dropped; the rest go in.
            const missing = err instanceof HttpError && err.status === 404 ? (err.details as { missing?: Array<{ season: number; episode: number }> } | undefined)?.missing : undefined;
            if (!missing?.length) throw err;
            const gone = new Set(missing.map((m) => `${m.season}:${m.episode}`));
            wanted = wanted.filter((w) => !gone.has(`${w.season}:${w.episode}`));
            if (wanted.length === 0) return void unmatched.push(`${label(item)}: episodes not found`);
            resolved = await resolveEpisodes(match.id, wanted);
          }
          const already = new Set(
            (await prisma.episodeProgress.findMany({ where: { userId, showId: resolved.show.id, watched: true }, select: { episodeId: true } })).map((p) => p.episodeId)
          );
          const fresh = resolved.episodes.filter((e) => !already.has(e.id));
          const dateOf = new Map(fresh.map((e) => [e.id, dates.get(`${e.seasonNumber}:${e.episodeNumber}`)]));
          await setEpisodesWatched(userId, resolved.show.id, fresh, true, (id) => dateOf.get(id));
          counts.episodes += fresh.length;
        }
      } catch (err) {
        // One title failing (TMDB hiccup) shouldn't lose the rest of the batch.
        console.error("Import item failed", label(item), err);
        unmatched.push(`${label(item)}: couldn't be imported right now`);
      }
    });

    return NextResponse.json({ ...counts, unmatched });
  } catch (err) {
    return errorResponse(err, "Import from another app");
  }
}
