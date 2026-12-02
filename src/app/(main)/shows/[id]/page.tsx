import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { PosterGlow, ambientArt } from "@/components/ambient/ambient-light";
import { SetAmbient } from "@/components/ambient/ambient-stage";
import { getEntertainmentProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/errors";
import { getBackdropUrl, getImageUrl, getProfileUrl } from "@/lib/tmdb-images";
import { formatRating, formatYear } from "@/lib/utils";
import { lookupImdbRating } from "@/lib/providers/omdb";
import { Badge } from "@/components/ui/badge";
import { MediaCard } from "@/components/cards/media-card";
import { HorizontalScroll } from "@/components/cards/section-row";
import { ShowActions } from "@/components/shows/show-actions";
import { TitleExtras } from "@/components/extras/title-extras";
import { SeasonsList } from "@/components/shows/seasons-list";
import { TitleCommunity } from "@/components/social/title-community";
import { FriendsOnTitle, TitleDiscussion } from "@/components/community/title-discussion";
import { HomeUnavailable } from "@/components/home/home-unavailable";
import { RetryButton } from "@/components/ui/retry-button";
import { Star, Calendar, Tv } from "lucide-react";

interface Props {
  params: Promise<{ id: string }>;
}

// One lookup per request, so the metadata and the page can't disagree about
// whether TMDB answered.
const getShow = cache((id: string) => getEntertainmentProvider().getShow(id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const show = await getShow(id);
    return {
      title: show.name,
      description: show.overview?.slice(0, 160),
    };
  } catch {
    // A missing show 404s, so this is the outage state: keep it out of search results.
    return { title: "TV Show", robots: { index: false } };
  }
}

export default async function ShowPage({ params }: Props) {
  const { id } = await params;

  // TMDB reads the leading digits of ids like "1.5"; only canonical ids render.
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();

  let show;
  try {
    show = await getShow(id);
  } catch (err) {
    if (err instanceof ProviderError && err.status === 404) notFound();
    // Anything else means TMDB couldn't be reached, not that the show doesn't exist.
    return <HomeUnavailable action={<RetryButton />} />;
  }

  // IMDb ratings come from OMDb; null when that key isn't configured.
  const imdb = await lookupImdbRating(show.imdbId ?? null, { kind: "tv", externalId: id });

  const trailer = show.videos.find((v) => v.type === "Trailer" && v.official)
    ?? show.videos.find((v) => v.type === "Trailer")
    ?? show.videos[0];

  return (
    <div className="relative isolate min-h-screen">
      <SetAmbient src={ambientArt(show.backdropPath, show.posterPath)} />
      {/* Backdrop: fades out into the ambient light behind it rather than into a flat edge. */}
      <div className="fade-out-bottom relative h-[50vh] sm:h-[60vh] lg:h-[65vh] overflow-hidden">
        {show.backdropPath && (
          <>
            <Image
              src={getBackdropUrl(show.backdropPath)}
              alt={show.name}
              fill
              priority
              className="object-cover"
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/15 to-transparent" />
          </>
        )}
      </div>

      <div className="relative -mt-[28vh] sm:-mt-[32vh] lg:-mt-[38vh] z-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row gap-8">
            {/* Poster */}
            <PosterGlow posterPath={show.posterPath} className="shrink-0 mx-auto lg:mx-0">
              <div className="relative w-44 sm:w-56 lg:w-64 poster-aspect rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/15">
                {show.posterPath ? (
                  <Image
                    src={getImageUrl(show.posterPath, "w500")}
                    alt={show.name}
                    fill
                    priority
                    className="object-cover"
                    sizes="256px"
                  />
                ) : (
                  <div className="absolute inset-0 bg-secondary flex items-center justify-center">
                    <span className="text-muted-foreground text-sm text-center p-4">{show.name}</span>
                  </div>
                )}
              </div>
            </PosterGlow>

            {/* Main info */}
            <div className="flex-1 min-w-0 pt-4 lg:pt-16">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight">{show.name}</h1>
              {show.originalName && show.originalName !== show.name && (
                <p className="text-muted-foreground mt-1 text-sm">{show.originalName}</p>
              )}

              {/* Meta */}
              <div className="flex flex-wrap items-center gap-3 mt-4">
                {show.firstAirDate && (
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    {formatYear(show.firstAirDate)}
                    {show.lastAirDate && show.lastAirDate !== show.firstAirDate && (
                      <span>– {formatYear(show.lastAirDate)}</span>
                    )}
                  </div>
                )}
                {imdb && (
                  <div className="flex items-center gap-1.5 text-sm">
                    <span className="rounded-sm bg-[#f5c518] px-1.5 py-0.5 text-[10px] font-black tracking-tight text-black">
                      IMDb
                    </span>
                    <span className="font-semibold">{imdb.rating.toFixed(1)}</span>
                    {imdb.votes != null && (
                      <span className="text-muted-foreground">
                        ({imdb.votes.toLocaleString()})
                      </span>
                    )}
                  </div>
                )}
                {show.voteAverage > 0 && (
                  <div className="flex items-center gap-1.5 text-sm">
                    <Star className="h-4 w-4 fill-primary text-primary" />
                    <span className="font-semibold">{formatRating(show.voteAverage)}</span>
                    <span className="text-muted-foreground">
                      TMDB ({show.voteCount.toLocaleString()})
                    </span>
                  </div>
                )}
                {show.numberOfSeasons > 0 && (
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Tv className="h-4 w-4" />
                    {show.numberOfSeasons} {show.numberOfSeasons === 1 ? "season" : "seasons"} · {show.numberOfEpisodes} episodes
                  </div>
                )}
                {show.status && (
                  <Badge variant={show.status === "Returning Series" ? "success" : "secondary"}>
                    {show.status}
                  </Badge>
                )}
              </div>

              {/* Networks */}
              {show.networks.length > 0 && (
                <div className="flex items-center gap-2 mt-2">
                  {show.networks.map((n) => (
                    <Badge key={n.id} variant="outline" className="text-xs">{n.name}</Badge>
                  ))}
                </div>
              )}

              {/* Genres */}
              {show.genres.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {show.genres.map((genre) => (
                    <Link key={genre.id} href={`/shows?genre=${genre.id}`}>
                      <Badge variant="secondary" className="hover:bg-accent cursor-pointer transition-colors">
                        {genre.name}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}

              {/* Actions */}
              <div className="mt-6">
                <ShowActions
                  showId={id}
                  showName={show.name}
                  trailer={trailer}
                />
                <div className="mt-4 max-w-2xl">
                  <TitleExtras kind="tv" id={id} title={show.name} />
                </div>
              </div>

              {/* Overview */}
              {show.overview && (
                <div className="mt-6 max-w-2xl">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2">Overview</h2>
                  <p className="text-foreground leading-relaxed">{show.overview}</p>
                </div>
              )}

              {/* Creators */}
              {show.creators.length > 0 && (
                <div className="mt-6">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                    Created by
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {show.creators.map((c) => (
                      <Link key={c.id} href={`/people/${c.id}`} className="text-sm hover:text-primary transition-colors">
                        {c.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Seasons */}
          <section className="mt-12">
            <h2 className="text-xl font-semibold mb-4">Seasons</h2>
            <SeasonsList seasons={show.seasons} showId={id} />
          </section>

          <FriendsOnTitle kind="tv" externalId={id} />
          <TitleDiscussion
            title={{ kind: "tv", id, name: show.name, posterPath: show.posterPath, year: show.firstAirDate?.slice(0, 4) }}
            allHref={`/shows/${id}/discussion`}
          />
          <TitleCommunity kind="tv" externalId={id} title={show.name} />

          {/* Cast */}
          {show.cast.length > 0 && (
            <section className="mt-12">
              <h2 className="text-xl font-semibold mb-4">Cast</h2>
              <HorizontalScroll>
                {show.cast.map((person) => (
                  <Link key={person.id} href={`/people/${person.id}`} className="shrink-0 w-24 group">
                    <div className="h-24 w-24 rounded-full overflow-hidden bg-secondary mx-auto">
                      {person.profilePath ? (
                        <Image
                          src={getProfileUrl(person.profilePath)}
                          alt={person.name}
                          width={96}
                          height={96}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="h-full w-full bg-secondary flex items-center justify-center text-lg font-semibold text-muted-foreground">
                          {person.name.charAt(0)}
                        </div>
                      )}
                    </div>
                    <p className="text-xs font-medium text-center mt-2 group-hover:text-primary transition-colors leading-tight">
                      {person.name}
                    </p>
                    {person.character && (
                      <p className="text-[10px] text-muted-foreground text-center leading-tight mt-0.5">
                        {person.character}
                      </p>
                    )}
                  </Link>
                ))}
              </HorizontalScroll>
            </section>
          )}

          {/* Trailer */}
          {trailer && (
            <section className="mt-12">
              <h2 className="text-xl font-semibold mb-4">Trailer</h2>
              <div className="backdrop-aspect max-w-3xl overflow-hidden rounded-2xl">
                <iframe
                  src={`https://www.youtube.com/embed/${trailer.key}`}
                  title={trailer.name}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full"
                />
              </div>
            </section>
          )}

          {/* Similar shows */}
          {show.similar.length > 0 && (
            <section className="mt-12">
              <h2 className="text-xl font-semibold mb-4">Similar Shows</h2>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
                {show.similar.slice(0, 12).map((s) => (
                  <MediaCard
                    key={s.id}
                    id={s.id}
                    title={s.name}
                    posterPath={s.posterPath}
                    releaseDate={s.firstAirDate}
                    rating={s.voteAverage}
                    mediaType="tv"
                  />
                ))}
              </div>
            </section>
          )}

          <div className="h-12" />
        </div>
      </div>
    </div>
  );
}
