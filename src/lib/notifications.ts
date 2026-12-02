import { prisma } from "@/lib/db/client";
import { getEntertainmentProvider } from "@/lib/providers";
import { daysBetweenKeys, isCalendarDate, latestTodayKey } from "@/lib/time-zone";

export const NOTIFICATION_TYPES = {
  NEW_EPISODE: {
    label: "New episodes",
    description: "When a new episode comes out for a series you're watching.",
  },
  MOVIE_RELEASE: {
    label: "Film releases",
    description: "When a film on your list comes out.",
  },
  FOLLOW: {
    label: "New followers",
    description: "When someone follows you.",
  },
  LIKE: {
    label: "Likes, reposts and saves",
    description: "When someone likes or reposts your post, likes your review or list, or saves your list.",
  },
  COMMENT: {
    label: "Replies and comments",
    description: "When someone replies to your post, or comments on your review or list.",
  },
  MENTION: {
    label: "Mentions and quotes",
    description: "When someone @mentions you or quotes your post.",
  },
  CLUB: {
    label: "Clubs",
    description: "When your club picks its film of the week, or someone joins a club you run.",
  },
  BADGE: {
    label: "Badges and challenges",
    description: "When you earn a badge or finish a challenge.",
  },
  LIST_INVITE: {
    label: "List invitations",
    description: "When someone invites you to edit a list with them.",
  },
} as const;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;

export function isNotificationType(value: unknown): value is NotificationType {
  return typeof value === "string" && value in NOTIFICATION_TYPES;
}

/** Releases older than this aren't news any more. */
const RECENT_DAYS = 7;
/** How often one user's notifications are checked, at most. */
const CHECK_EVERY_MS = 30 * 60 * 1000;
/** Titles checked per run; each is one (cached) TMDB lookup. */
const MAX_SHOWS = 40;
const MAX_MOVIES = 40;

const lastChecked = new Map<string, number>();
const running = new Set<string>();

/** Which notification types the user has switched off (everything is on by default). */
export async function disabledTypes(userId: string): Promise<Set<NotificationType>> {
  const prefs = await prisma.notificationPreference.findMany({ where: { userId, enabled: false }, select: { type: true } });
  return new Set(prefs.map((p) => p.type).filter(isNotificationType));
}

/**
 * Creates the user's notifications for anything released since they last
 * looked: new episodes of shows they're watching, and films from their list
 * coming out. Nothing runs in the background between visits, so this is
 * called when a signed-in user loads the app, at most every half hour per
 * user. Each episode or film is announced once.
 */
export async function syncNotifications(userId: string, { force = false } = {}): Promise<void> {
  const now = Date.now();
  if (running.has(userId)) return;
  if (!force && now - (lastChecked.get(userId) ?? 0) < CHECK_EVERY_MS) return;
  running.add(userId);
  lastChecked.set(userId, now);
  if (lastChecked.size > 50_000) lastChecked.delete(lastChecked.keys().next().value!);

  try {
    const off = await disabledTypes(userId);
    const today = latestTodayKey(now);
    if (!off.has("NEW_EPISODE")) await newEpisodes(userId, today);
    if (!off.has("MOVIE_RELEASE")) await movieReleases(userId, today);
  } catch (err) {
    console.error(`Checking notifications for ${userId} failed`, err);
  } finally {
    running.delete(userId);
  }
}

const recent = (airDate: string | null | undefined, today: string) =>
  !!airDate && isCalendarDate(airDate) && daysBetweenKeys(airDate, today) >= 0 && daysBetweenKeys(airDate, today) <= RECENT_DAYS;

async function alreadySent(userId: string, type: NotificationType, linkUrl: string) {
  return !!(await prisma.notification.findFirst({ where: { userId, type, linkUrl }, select: { id: true } }));
}

async function newEpisodes(userId: string, today: string) {
  // Shows with watched episodes, most recently watched first, minus stopped ones.
  const [progress, stopped] = await Promise.all([
    prisma.episodeProgress.groupBy({
      by: ["showId"],
      where: { userId, watched: true, episode: { seasonNumber: { gt: 0 } } },
      _max: { watchedAt: true },
      orderBy: { _max: { watchedAt: "desc" } },
      take: MAX_SHOWS,
    }),
    prisma.userShow.findMany({ where: { userId, status: "DROPPED" }, select: { showId: true } }),
  ]);
  const skip = new Set(stopped.map((s) => s.showId));
  const showIds = progress.map((p) => p.showId).filter((id) => !skip.has(id));
  if (showIds.length === 0) return;

  const shows = await prisma.tVShow.findMany({ where: { id: { in: showIds } }, select: { id: true, externalId: true, name: true, posterPath: true } });
  const provider = getEntertainmentProvider();

  for (const show of shows) {
    try {
      const detail = await provider.getShow(show.externalId);
      const episode = detail.lastEpisodeToAir;
      if (!episode || !recent(episode.airDate, today)) continue;

      // Only for people keeping up: they've watched this season or the one
      // before. Someone still on season 1 doesn't need to hear about season 5.
      const [keepingUp, seen] = await Promise.all([
        prisma.episodeProgress.findFirst({
          where: {
            userId,
            showId: show.id,
            watched: true,
            episode: { seasonNumber: { in: [episode.seasonNumber, episode.seasonNumber - 1].filter((n) => n > 0) } },
          },
          select: { id: true },
        }),
        prisma.episodeProgress.findFirst({
          where: {
            userId,
            showId: show.id,
            watched: true,
            episode: { seasonNumber: episode.seasonNumber, episodeNumber: episode.episodeNumber },
          },
          select: { id: true },
        }),
      ]);
      if (!keepingUp || seen) continue;

      const linkUrl = `/shows/${show.externalId}/season/${episode.seasonNumber}#episode-${episode.episodeNumber}`;
      if (await alreadySent(userId, "NEW_EPISODE", linkUrl)) continue;

      await prisma.notification.create({
        data: {
          userId,
          type: "NEW_EPISODE",
          title: `New episode of ${detail.name || show.name}`,
          body: `S${episode.seasonNumber}:E${episode.episodeNumber}${episode.name ? ` · ${episode.name}` : ""} is out.`,
          imageUrl: detail.posterPath ?? show.posterPath,
          linkUrl,
        },
      });
    } catch {
      // TMDB unavailable for this show: try again next time.
    }
  }
}

async function movieReleases(userId: string, today: string) {
  const listed = await prisma.watchlistItem.findMany({
    where: { userId, movieId: { not: null } },
    orderBy: { addedAt: "desc" },
    take: MAX_MOVIES * 2,
    select: { movie: { select: { id: true, externalId: true, title: true, posterPath: true, releaseDate: true } } },
  });
  const watched = new Set(
    (await prisma.userMovie.findMany({ where: { userId, status: "COMPLETED" }, select: { movieId: true } })).map((m) => m.movieId)
  );

  // Films not watched yet whose stored date is unknown, upcoming, or recent.
  const cutoff = Date.now() - (RECENT_DAYS + 1) * 86_400_000;
  const candidates = listed
    .map((l) => l.movie!)
    .filter((m) => m && !watched.has(m.id) && (!m.releaseDate || m.releaseDate.getTime() >= cutoff))
    .slice(0, MAX_MOVIES);
  const provider = getEntertainmentProvider();

  for (const movie of candidates) {
    try {
      const detail = await provider.getMovie(movie.externalId);
      if (!recent(detail.releaseDate, today)) continue;

      const linkUrl = `/movies/${movie.externalId}`;
      if (await alreadySent(userId, "MOVIE_RELEASE", linkUrl)) continue;

      await prisma.notification.create({
        data: {
          userId,
          type: "MOVIE_RELEASE",
          title: `${detail.title || movie.title} is out`,
          body: "A film on your list has been released.",
          imageUrl: detail.posterPath ?? movie.posterPath,
          linkUrl,
        },
      });
    } catch {
      // TMDB unavailable for this film: try again next time.
    }
  }
}
