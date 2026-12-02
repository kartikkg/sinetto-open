import { connection } from "next/server";
import { getEntertainmentProvider } from "@/lib/providers";
import { NfRow } from "@/components/netflix/nf-row";
import { HomeUnavailable } from "@/components/home/home-unavailable";
import { ContinueWatchingRow } from "@/components/tracking/continue-watching";
import { NfBillboard } from "@/components/netflix/nf-billboard";
import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import { cn } from "@/lib/utils";
import { RetryButton } from "@/components/ui/retry-button";
import { toCardItem, toCardSummary, type CardItem, type CardSummary } from "@/lib/card-item";
import { latestTodayKey } from "@/lib/time-zone";

interface DiscoverRow {
  title: string;
  viewAllHref?: string;
  fetcher: () => Promise<CardSummary[]>;
}

type ProviderItem = Omit<Parameters<typeof toCardItem>[0], "mediaType">;

// Rows render their first few cards up front and the rest on scroll, so a
// full page of results costs little; only card fields are sent (toCardSummary).
const cards = (mediaType: "movie" | "tv", results: ProviderItem[]) =>
  results.map((r) => toCardSummary(toCardItem({ ...r, mediaType })));

const tmdb = () => getEntertainmentProvider();

const ROWS: DiscoverRow[] = [
  {
    title: "Trending Movies",
    viewAllHref: "/movies",
    fetcher: async () => cards("movie", (await tmdb().getTrendingMovies("week")).results),
  },
  {
    title: "Trending TV Shows",
    viewAllHref: "/shows",
    fetcher: async () => cards("tv", (await tmdb().getTrendingShows("week")).results),
  },
  {
    title: "Popular Movies",
    viewAllHref: "/movies",
    fetcher: async () => cards("movie", (await tmdb().getPopularMovies()).results),
  },
  {
    title: "Popular TV Shows",
    viewAllHref: "/shows",
    fetcher: async () => cards("tv", (await tmdb().getPopularShows()).results),
  },
  {
    title: "Top Rated Movies",
    fetcher: async () => cards("movie", (await tmdb().getTopRatedMovies()).results),
  },
  {
    title: "Top Rated TV Shows",
    fetcher: async () => cards("tv", (await tmdb().getTopRatedShows()).results),
  },
  {
    title: "Coming Soon",
    // This page is cached for everyone, so it can't know the viewer's date.
    fetcher: async () => cards("movie", (await tmdb().getUpcomingMovieReleases(latestTodayKey())).results),
  },
  {
    title: "Now Playing in Theaters",
    fetcher: async () => cards("movie", (await tmdb().getNowPlayingMovies()).results),
  },
];

export const metadata = { title: "New & Popular" };

/**
 * The hero: this week's most-trending film with artwork and a summary (a
 * series if no film qualifies). Undefined when TMDB can't be reached.
 */
async function loadFeatured(): Promise<CardItem | null | undefined> {
  try {
    const films = (await tmdb().getTrendingMovies("week")).results;
    const film = films.find((r) => r.backdropPath && r.overview);
    if (film) return toCardItem({ ...film, mediaType: "movie" });
    const shows = (await tmdb().getTrendingShows("week")).results;
    const show = shows.find((r) => r.backdropPath && r.overview);
    return show ? toCardItem({ ...show, mediaType: "tv" }) : null;
  } catch {
    return undefined;
  }
}

export default async function DiscoverPage() {
  const [results, featured] = await Promise.all([Promise.allSettled(ROWS.map((row) => row.fetcher())), loadFeatured()]);

  // A row whose request failed isn't an empty row, so this render mustn't be
  // cached. Opting out of static rendering means a background refresh fails
  // and Next keeps serving the last complete page; at build time the page is
  // rendered per request instead of baking the gaps in. A row TMDB returns
  // with no results is a successful load and caches normally.
  if (results.some((r) => r.status === "rejected") || featured === undefined) await connection();

  if (results.every((r) => r.status === "rejected")) {
    return <HomeUnavailable action={<RetryButton />} />;
  }

  return (
    // The page is lit by the hero's artwork, and on desktop by whichever card is hovered.
    <>
    <SetAmbient src={featured ? ambientArt(featured.backdropPath, featured.posterPath) : null} />
      {/* Under the transparent top bar, like the hero of a streaming app. */}
      <div className="relative isolate -mt-16 pb-16">
      <h1 className="sr-only">New &amp; Popular</h1>
      {featured && <NfBillboard item={featured} />}

      {/* The rows rise a little into the bottom of the hero. */}
      <div className={cn("relative z-10 space-y-2", featured ? "-mt-[11vh] sm:-mt-[13vh]" : "pt-24")}>
        <ContinueWatchingRow />
        {ROWS.map((row, i) => {
          const result = results[i];
          if (result.status !== "fulfilled" || result.value.length === 0) return null;
          return <NfRow key={row.title} title={row.title} items={result.value} viewAllHref={row.viewAllHref} />;
        })}
      </div>
      </div>
    </>
  );
}
