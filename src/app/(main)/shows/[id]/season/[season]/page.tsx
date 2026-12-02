import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { getEntertainmentProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/errors";
import { getImageUrl } from "@/lib/tmdb-images";
import { formatDate } from "@/lib/utils";
import { EpisodeList } from "@/components/shows/episode-list";
import { todayKey } from "@/lib/time-zone";
import { getViewerTimeZone } from "@/lib/viewer-time-zone";
import { HomeUnavailable } from "@/components/home/home-unavailable";
import { RetryButton } from "@/components/ui/retry-button";
import { ArrowLeft, Calendar } from "lucide-react";
import { prisma } from "@/lib/db/client";

/** How many posts each episode of a season has (top-level, by visible members). */
async function talkPerEpisode(showExternalId: string, season: number): Promise<Record<number, number>> {
  const show = await prisma.tVShow.findFirst({ where: { externalId: showExternalId, externalSource: "tmdb" }, select: { id: true } });
  if (!show) return {};
  const groups = await prisma.post.groupBy({
    by: ["episodeNumber"],
    where: {
      showId: show.id,
      seasonNumber: season,
      episodeNumber: { not: null },
      isReply: false,
      deletedAt: null,
      removedAt: null,
      author: { suspendedAt: null, username: { not: null } },
    },
    _count: { _all: true },
  });
  return Object.fromEntries(groups.map((g) => [g.episodeNumber!, g._count._all]));
}

interface Props {
  params: Promise<{ id: string; season: string }>;
}

// One lookup per request, so the metadata and the page can't disagree about
// whether TMDB answered.
const getShowSeason = cache((id: string, seasonNum: number) => {
  const provider = getEntertainmentProvider();
  return Promise.all([provider.getShow(id), provider.getSeason(id, seasonNum)]);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, season } = await params;
  try {
    const [show, seasonData] = await getShowSeason(id, Number(season));
    return { title: `${show.name} — ${seasonData.name || `Season ${season}`}` };
  } catch {
    // A missing show or season 404s, so this is the outage state: keep it out of search results.
    return { title: `Season ${season}`, robots: { index: false } };
  }
}

export default async function SeasonPage({ params }: Props) {
  const { id, season } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id) || !/^\d{1,4}$/.test(season)) notFound();
  const seasonNum = Number(season);

  let show;
  let seasonData;
  try {
    [show, seasonData] = await getShowSeason(id, seasonNum);
  } catch (err) {
    if (err instanceof ProviderError && err.status === 404) notFound();
    // Anything else means TMDB couldn't be reached, not that the season doesn't exist.
    return <HomeUnavailable action={<RetryButton />} />;
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8">
      <SetAmbient src={ambientArt(null, seasonData.posterPath)} />
      {/* Back link */}
      <Link
        href={`/shows/${id}`}
        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to {show.name}
      </Link>

      {/* Season header */}
      <div className="flex gap-6 mb-8">
        {seasonData.posterPath && (
          <div className="relative w-24 sm:w-32 poster-aspect self-start rounded-xl overflow-hidden shadow-lg shrink-0">
            <Image
              src={getImageUrl(seasonData.posterPath, "w342")}
              alt={seasonData.name}
              fill
              className="object-cover"
              sizes="128px"
            />
          </div>
        )}
        <div>
          <p className="text-sm text-muted-foreground">{show.name}</p>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">
            {seasonData.name || `Season ${seasonNum}`}
          </h1>
          <div className="flex items-center gap-3 mt-2 text-sm text-muted-foreground">
            {seasonData.airDate && (
              <span className="flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                {formatDate(seasonData.airDate)}
              </span>
            )}
            <span>{seasonData.episodeCount} episodes</span>
          </div>
          {seasonData.overview && (
            <p className="text-sm text-muted-foreground mt-3 max-w-xl leading-relaxed">
              {seasonData.overview}
            </p>
          )}
        </div>
      </div>

      {/* Episodes */}
      <div>
        <h2 className="text-lg font-semibold mb-4">Episodes</h2>
        <EpisodeList
          episodes={seasonData.episodes}
          showId={id}
          seasonNumber={seasonNum}
          today={todayKey(await getViewerTimeZone())}
          talk={await talkPerEpisode(id, seasonNum)}
        />
      </div>
    </div>
  );
}
