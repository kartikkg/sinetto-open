import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { LocalWatchlist } from "@/components/tracking/local-watchlist";
import { NfGrid } from "@/components/netflix/nf-grid";
import { movieRowToCard, showRowToCard, type CardItem } from "@/lib/card-item";
import { WatchlistTabs, type WatchlistTab as Tab } from "@/components/tracking/watchlist-tabs";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";

export const metadata = { title: "My List" };

interface Props {
  searchParams: Promise<{ tab?: string }>;
}

const MOVIE_FIELDS = {
  externalId: true,
  title: true,
  overview: true,
  posterPath: true,
  backdropPath: true,
  releaseDate: true,
  voteAverage: true,
} as const;

const SHOW_FIELDS = {
  externalId: true,
  name: true,
  overview: true,
  posterPath: true,
  backdropPath: true,
  firstAirDate: true,
  voteAverage: true,
  numberOfSeasons: true,
  status: true,
} as const;

type Buckets = Record<Tab, CardItem[]>;

async function loadBuckets(userId: string): Promise<Buckets> {
  const [saved, userMovies, userShows, showProgress, favourites] = await Promise.all([
    prisma.watchlistItem.findMany({
      where: { userId },
      orderBy: { addedAt: "desc" },
      select: { movie: { select: MOVIE_FIELDS }, show: { select: SHOW_FIELDS } },
    }),
    prisma.userMovie.findMany({
      where: { userId, status: { in: ["COMPLETED", "PAUSED"] } },
      orderBy: { updatedAt: "desc" },
      select: { status: true, updatedAt: true, movie: { select: MOVIE_FIELDS } },
    }),
    // Shows with a status the user chose, most recently changed first.
    prisma.userShow.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: { status: true, updatedAt: true, show: { select: SHOW_FIELDS } },
    }),
    // Every show with at least one watched episode, plus its episode total so
    // finished series can be told apart from ones still in progress. TMDB's
    // total leaves out specials (season 0), so the watched count does too.
    prisma.tVShow.findMany({
      where: { episodeProgress: { some: { userId, watched: true } } },
      select: {
        ...SHOW_FIELDS,
        numberOfEpisodes: true,
        _count: {
          select: {
            episodeProgress: { where: { userId, watched: true, episode: { seasonNumber: { gt: 0 } } } },
          },
        },
      },
    }),
    prisma.favorite.findMany({
      where: { userId, OR: [{ movieId: { not: null } }, { showId: { not: null } }] },
      orderBy: { createdAt: "desc" },
      select: { movie: { select: MOVIE_FIELDS }, show: { select: SHOW_FIELDS } },
    }),
  ]);

  const watching: CardItem[] = [];
  const watchedShows: CardItem[] = [];
  const onHold: Array<{ card: CardItem; at: Date }> = [];
  const placed = new Set<string>();
  const startedByStatus: typeof userShows = [];

  // On hold, stopped and completed decide where a show goes. A stopped show
  // is listed as watched, since they did watch part of it.
  for (const row of userShows) {
    const { status, updatedAt, show } = row;
    const card = showRowToCard(show);
    if (status === "PAUSED") onHold.push({ card, at: updatedAt });
    else if (status === "DROPPED") watchedShows.push({ ...card, badge: "Stopped" });
    else if (status === "COMPLETED") watchedShows.push(card);
    else {
      if (status === "WATCHING") startedByStatus.push(row);
      continue;
    }
    placed.add(show.externalId);
  }

  // Otherwise episodes do: finished or still going.
  for (const show of showProgress) {
    if (placed.has(show.externalId)) continue;
    placed.add(show.externalId);
    const seen = show._count.episodeProgress;
    const total = show.numberOfEpisodes ?? 0;
    const card = showRowToCard(show);
    if (total > 0 && seen >= total) watchedShows.push(card);
    else watching.push(card);
  }

  // Marked as watching before any episodes were.
  for (const { show } of startedByStatus) {
    if (!placed.has(show.externalId)) watching.push(showRowToCard(show));
  }

  const watchedMovies: CardItem[] = [];
  for (const { status, updatedAt, movie } of userMovies) {
    const card = movieRowToCard(movie);
    if (status === "PAUSED") onHold.push({ card, at: updatedAt });
    else watchedMovies.push(card);
  }

  return {
    list: saved
      .map((s) => (s.movie ? movieRowToCard(s.movie) : s.show ? showRowToCard(s.show) : null))
      .filter((c): c is CardItem => c !== null),
    watching,
    "on-hold": onHold.sort((a, b) => b.at.getTime() - a.at.getTime()).map((h) => h.card),
    watched: [...watchedMovies, ...watchedShows],
    favourites: favourites
      .map((f) => (f.movie ? movieRowToCard(f.movie) : f.show ? showRowToCard(f.show) : null))
      .filter((c): c is CardItem => c !== null),
  };
}

const EMPTY_COPY: Record<Tab, { title: string; body: string }> = {
  list: {
    title: "Your list is empty",
    body: "Add titles with the + button on any card to save them for later.",
  },
  watching: {
    title: "Nothing in progress",
    body: "Mark an episode as watched and the series will show up here.",
  },
  "on-hold": {
    title: "Nothing on hold",
    body: "Put a series or film on hold from its page to set it aside for a while. Your progress stays.",
  },
  favourites: {
    title: "No favourites yet",
    body: "Tap the heart on a film or series page to keep it here.",
  },
  watched: {
    title: "Nothing finished yet",
    body: "Movies you've watched, and series you've finished or stopped, collect here.",
  },
};

export default async function WatchlistPage({ searchParams }: Props) {
  const session = await auth();

  // Without an account, My List is backed by on-device tracking.
  if (!session?.user?.id) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-center gap-3">
          <Bookmark className="h-7 w-7 text-primary" />
          <div>
            <h1 className="text-3xl font-bold">My List</h1>
            <p className="text-sm text-muted-foreground">
              Saved on this device.{" "}
              <Link href="/auth/signup" className="text-white hover:underline">
                Create an account
              </Link>{" "}
              to sync everywhere.
            </p>
          </div>
        </div>
        <LocalWatchlist />
      </div>
    );
  }

  const { tab } = await searchParams;
  const active: Tab = tab === "watching" || tab === "on-hold" || tab === "watched" || tab === "favourites" ? tab : "list";

  const buckets = await loadBuckets(session.user.id);
  const items = buckets[active];
  const empty = EMPTY_COPY[active];
  // Lit by the first title in this tab, or else anything on the list.
  const lit = [...items, ...Object.values(buckets).flat()].find((i) => i.backdropPath || i.posterPath);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <SetAmbient src={lit ? ambientArt(lit.backdropPath, lit.posterPath) : null} />
      <div className="mb-6 flex items-center gap-3">
        <Bookmark className="h-7 w-7 text-primary" />
        <h1 className="text-3xl font-bold">My List</h1>
      </div>

      <WatchlistTabs
        active={active}
        counts={{
          list: buckets.list.length,
          watching: buckets.watching.length,
          "on-hold": buckets["on-hold"].length,
          watched: buckets.watched.length,
          favourites: buckets.favourites.length,
        }}
      />

      {items.length === 0 ? (
        <div className="py-20 text-center">
          <Bookmark className="mx-auto h-12 w-12 text-muted-foreground" />
          <h2 className="mt-4 text-xl font-semibold">{empty.title}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{empty.body}</p>
          <Link href="/discover" className="mt-4 inline-block font-medium text-white hover:underline">
            Find something to watch →
          </Link>
        </div>
      ) : (
        <NfGrid items={items} />
      )}
    </div>
  );
}
