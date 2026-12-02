import { prisma } from "@/lib/db/client";
import type { Episode, Prisma } from "@prisma/client";
import { SET_ASIDE } from "@/lib/tracking/set-aside";

/**
 * Marks episodes watched or unwatched for one user, atomically.
 *
 * Progress and history are written in a single transaction, so a request can
 * never leave half its episodes updated. History is upserted against the
 * (user, episode) unique index: marking an already-watched episode again —
 * sequentially or concurrently — keeps the single original entry.
 *
 * Marking an episode watched on a show that's on hold or stopped puts it
 * back to watching: the user has picked it up again.
 */
export async function setEpisodesWatched(
  userId: string,
  showId: string,
  episodes: Episode[],
  watched: boolean,
  /** When each was watched, for imports that know; otherwise now. */
  watchedAt?: (episodeId: string) => Date | undefined
): Promise<void> {
  if (episodes.length === 0) return;
  const now = new Date();

  const ops: Prisma.PrismaPromise<unknown>[] = episodes.flatMap((ep) => {
    const when = watchedAt?.(ep.id) ?? now;
    return [
      prisma.episodeProgress.upsert({
        where: { userId_episodeId: { userId, episodeId: ep.id } },
        create: { userId, episodeId: ep.id, showId, watched, watchedAt: watched ? when : null },
        update: { watched, watchedAt: watched ? when : null },
      }),
      watched
        ? prisma.watchHistory.upsert({
            where: { userId_episodeId: { userId, episodeId: ep.id } },
            create: { userId, showId, episodeId: ep.id, watchedAt: when },
            update: {},
          })
        : prisma.watchHistory.deleteMany({ where: { userId, episodeId: ep.id } }),
    ];
  });

  if (watched) {
    ops.push(
      prisma.userShow.updateMany({
        where: { userId, showId, status: { in: SET_ASIDE } },
        data: { status: "WATCHING" },
      })
    );
  }

  await prisma.$transaction(ops);
}
