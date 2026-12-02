import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Calendar, ChevronLeft, ChevronRight, Clock, Star } from "lucide-react";
import { getEntertainmentProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/errors";
import { getBackdropUrl, getStillUrl } from "@/lib/tmdb-images";
import { formatDate, formatRating, formatRuntime } from "@/lib/utils";
import { todayKey } from "@/lib/time-zone";
import { getViewerTimeZone } from "@/lib/viewer-time-zone";
import { reactionSummary } from "@/lib/community/reactions";
import { getViewer } from "@/lib/social/viewer";
import { HomeUnavailable } from "@/components/home/home-unavailable";
import { RetryButton } from "@/components/ui/retry-button";
import { EpisodeActions } from "@/components/shows/episode-actions";
import { SpoilerShield } from "@/components/community/spoiler-shield";
import { TitleDiscussion } from "@/components/community/title-discussion";

interface Props {
  params: Promise<{ id: string; season: string; episode: string }>;
}

const getShowSeason = cache((id: string, season: number) => {
  const provider = getEntertainmentProvider();
  return Promise.all([provider.getShow(id), provider.getSeason(id, season)]);
});

function parse(p: { id: string; season: string; episode: string }) {
  if (!/^[1-9]\d{0,9}$/.test(p.id) || !/^\d{1,4}$/.test(p.season) || !/^[1-9]\d{0,4}$/.test(p.episode)) return null;
  return { id: p.id, season: Number(p.season), episode: Number(p.episode) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const ref = parse(await params);
  if (!ref) return { title: "Episode" };
  try {
    const [show, season] = await getShowSeason(ref.id, ref.season);
    const ep = season.episodes.find((e) => e.episodeNumber === ref.episode);
    const title = `${show.name} S${ref.season}:E${ref.episode}${ep?.name ? `: ${ep.name}` : ""}`;
    return { title, description: ep?.overview || undefined };
  } catch {
    return { title: "Episode", robots: { index: false } };
  }
}

/** One episode: what it is, whether you've watched it, how it felt, and the talk about it. */
export default async function EpisodePage({ params }: Props) {
  const ref = parse(await params);
  if (!ref) notFound();

  let show;
  let season;
  try {
    [show, season] = await getShowSeason(ref.id, ref.season);
  } catch (err) {
    if (err instanceof ProviderError && err.status === 404) notFound();
    return <HomeUnavailable action={<RetryButton />} />;
  }
  const index = season.episodes.findIndex((e) => e.episodeNumber === ref.episode);
  if (index < 0) notFound();
  const ep = season.episodes[index];

  const [viewer, timeZone] = await Promise.all([getViewer(), getViewerTimeZone()]);
  const reactions = await reactionSummary({ kind: "episode", id: ref.id, season: ref.season, episode: ref.episode }, viewer?.id ?? null);
  const aired = !!ep.airDate && ep.airDate.slice(0, 10) <= todayKey(timeZone);

  const base = `/shows/${ref.id}/season/${ref.season}`;
  const prev = season.episodes[index - 1];
  const next = season.episodes[index + 1];
  const hasNextSeason = !next && show.seasons.some((s) => s.seasonNumber === ref.season + 1);
  const code = `S${ref.season}:E${ref.episode}`;
  const image = ep.stillPath ? getStillUrl(ep.stillPath) : show.backdropPath ? getBackdropUrl(show.backdropPath) : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Lit by the episode's own still, else the series. */}
      <SetAmbient src={ambientArt(ep.stillPath ?? show.backdropPath, null)} />
      <Link href={base} className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-white">
        <ArrowLeft className="h-4 w-4" /> {season.name || `Season ${ref.season}`}
      </Link>

      {image && (
        <div className="relative mb-6 aspect-video w-full overflow-hidden rounded-2xl bg-secondary shadow-xl">
          <Image src={image} alt="" fill priority sizes="(max-width: 896px) 100vw, 896px" className="object-cover" />
        </div>
      )}

      <p className="text-sm text-muted-foreground">
        <Link href={`/shows/${ref.id}`} className="hover:text-white hover:underline">
          {show.name}
        </Link>{" "}
        · Season {ref.season}, Episode {ref.episode}
      </p>
      <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{ep.name || `Episode ${ref.episode}`}</h1>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {ep.airDate && (
          <span className="flex items-center gap-1">
            <Calendar className="h-4 w-4" /> {formatDate(ep.airDate)}
          </span>
        )}
        {ep.runtime ? (
          <span className="flex items-center gap-1">
            <Clock className="h-4 w-4" /> {formatRuntime(ep.runtime)}
          </span>
        ) : null}
        {ep.voteAverage > 0 && (
          <span className="flex items-center gap-1">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {formatRating(ep.voteAverage)} TMDB
          </span>
        )}
      </div>
      {ep.overview && <p className="mt-4 max-w-2xl leading-relaxed text-white/85">{ep.overview}</p>}

      <div className="mt-6">
        <EpisodeActions showId={ref.id} season={ref.season} episode={ref.episode} label={`${show.name} ${code}`} aired={aired} reactions={reactions} />
      </div>

      <nav className="mt-8 grid grid-cols-2 gap-3" aria-label="Episodes">
        {prev ? (
          <Link href={`${base}/episode/${prev.episodeNumber}`} className="group min-w-0 rounded-xl border border-border bg-card p-3 text-sm hover:bg-white/5">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <ChevronLeft className="h-3.5 w-3.5" /> Previous
            </span>
            <span className="mt-0.5 block truncate font-medium group-hover:text-primary">
              E{prev.episodeNumber} · {prev.name || `Episode ${prev.episodeNumber}`}
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`${base}/episode/${next.episodeNumber}`} className="group min-w-0 rounded-xl border border-border bg-card p-3 text-right text-sm hover:bg-white/5">
            <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
              Next <ChevronRight className="h-3.5 w-3.5" />
            </span>
            <span className="mt-0.5 block truncate font-medium group-hover:text-primary">
              E{next.episodeNumber} · {next.name || `Episode ${next.episodeNumber}`}
            </span>
          </Link>
        ) : hasNextSeason ? (
          <Link href={`/shows/${ref.id}/season/${ref.season + 1}`} className="group min-w-0 rounded-xl border border-border bg-card p-3 text-right text-sm hover:bg-white/5">
            <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
              Next <ChevronRight className="h-3.5 w-3.5" />
            </span>
            <span className="mt-0.5 block truncate font-medium group-hover:text-primary">Season {ref.season + 1}</span>
          </Link>
        ) : null}
      </nav>

      <SpoilerShield showId={ref.id} season={ref.season} episode={ref.episode}>
        <TitleDiscussion
          title={{ kind: "tv", id: ref.id, name: show.name, posterPath: show.posterPath, year: show.firstAirDate?.slice(0, 4), season: ref.season, episode: ref.episode }}
          allHref={`/shows/${ref.id}/discussion?season=${ref.season}&episode=${ref.episode}`}
        />
      </SpoilerShield>
    </div>
  );
}
