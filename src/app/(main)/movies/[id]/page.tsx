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
import { formatDate, formatRuntime, formatRating } from "@/lib/utils";
import { lookupImdbRating } from "@/lib/providers/omdb";
import { Badge } from "@/components/ui/badge";
import { MediaCard } from "@/components/cards/media-card";
import { HorizontalScroll } from "@/components/cards/section-row";
import { MovieActions } from "@/components/movies/movie-actions";
import { TitleExtras } from "@/components/extras/title-extras";
import { TitleCommunity } from "@/components/social/title-community";
import { FriendsOnTitle, TitleDiscussion } from "@/components/community/title-discussion";
import { HomeUnavailable } from "@/components/home/home-unavailable";
import { RetryButton } from "@/components/ui/retry-button";
import { reactionSummary } from "@/lib/community/reactions";
import { getViewer } from "@/lib/social/viewer";
import { Star, Clock, Calendar, Globe } from "lucide-react";

interface Props {
  params: Promise<{ id: string }>;
}

// One lookup per request, so the metadata and the page can't disagree about
// whether TMDB answered.
const getMovie = cache((id: string) => getEntertainmentProvider().getMovie(id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const movie = await getMovie(id);
    return {
      title: movie.title,
      description: movie.overview?.slice(0, 160),
    };
  } catch {
    // A missing movie 404s, so this is the outage state: keep it out of search results.
    return { title: "Movie", robots: { index: false } };
  }
}

export default async function MoviePage({ params }: Props) {
  const { id } = await params;

  // TMDB reads the leading digits of ids like "1.5"; only canonical ids render.
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();

  let movie;
  try {
    movie = await getMovie(id);
  } catch (err) {
    if (err instanceof ProviderError && err.status === 404) notFound();
    // Anything else means TMDB couldn't be reached, not that the movie doesn't exist.
    return <HomeUnavailable action={<RetryButton />} />;
  }

  // IMDb ratings are a separate service (OMDb); null when it isn't configured.
  const [imdb, reactions] = await Promise.all([
    lookupImdbRating(movie.imdbId ?? null, { kind: "movie", externalId: id }),
    getViewer().then((viewer) => reactionSummary({ kind: "movie", id }, viewer?.id ?? null)),
  ]);

  const trailer = movie.videos.find((v) => v.type === "Trailer" && v.official)
    ?? movie.videos.find((v) => v.type === "Trailer")
    ?? movie.videos[0];

  const directors = movie.crew.filter((c) => c.job === "Director");
  const writers = movie.crew.filter((c) => ["Writer", "Screenplay", "Story"].includes(c.job));

  return (
    <div className="relative isolate min-h-screen">
      <SetAmbient src={ambientArt(movie.backdropPath, movie.posterPath)} />
      {/* Backdrop: fades out into the ambient light behind it rather than into a flat edge. */}
      <div className="fade-out-bottom relative h-[50vh] sm:h-[60vh] lg:h-[70vh] overflow-hidden">
        {movie.backdropPath && (
          <>
            <Image
              src={getBackdropUrl(movie.backdropPath)}
              alt={movie.title}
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

      {/* Content overlaid on backdrop */}
      <div className="relative -mt-[30vh] sm:-mt-[35vh] lg:-mt-[40vh] z-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row gap-8">
            {/* Poster */}
            <PosterGlow posterPath={movie.posterPath} className="shrink-0 mx-auto lg:mx-0">
              <div className="relative w-44 sm:w-56 lg:w-64 poster-aspect rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/15">
                {movie.posterPath ? (
                  <Image
                    src={getImageUrl(movie.posterPath, "w500")}
                    alt={movie.title}
                    fill
                    priority
                    className="object-cover"
                    sizes="256px"
                  />
                ) : (
                  <div className="absolute inset-0 bg-secondary flex items-center justify-center">
                    <span className="text-muted-foreground text-sm text-center p-4">{movie.title}</span>
                  </div>
                )}
              </div>
            </PosterGlow>

            {/* Main info */}
            <div className="flex-1 min-w-0 pt-4 lg:pt-16">
              {/* Title */}
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight">
                {movie.title}
              </h1>
              {movie.originalTitle && movie.originalTitle !== movie.title && (
                <p className="text-muted-foreground mt-1 text-sm">{movie.originalTitle}</p>
              )}
              {movie.tagline && (
                <p className="text-muted-foreground italic mt-2">&ldquo;{movie.tagline}&rdquo;</p>
              )}

              {/* Meta row */}
              <div className="flex flex-wrap items-center gap-3 mt-4">
                {movie.releaseDate && (
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    {formatDate(movie.releaseDate)}
                  </div>
                )}
                {movie.runtime && (
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    {formatRuntime(movie.runtime)}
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
                        ({imdb.votes.toLocaleString()} votes)
                      </span>
                    )}
                  </div>
                )}
                {movie.voteAverage > 0 && (
                  <div className="flex items-center gap-1.5 text-sm">
                    <Star className="h-4 w-4 fill-primary text-primary" />
                    <span className="font-semibold">{formatRating(movie.voteAverage)}</span>
                    <span className="text-muted-foreground">
                      TMDB ({movie.voteCount.toLocaleString()})
                    </span>
                  </div>
                )}
                {movie.originalLanguage && (
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Globe className="h-4 w-4" />
                    {movie.originalLanguage.toUpperCase()}
                  </div>
                )}
              </div>

              {/* Genres */}
              {movie.genres.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {movie.genres.map((genre) => (
                    <Link key={genre.id} href={`/movies?genre=${genre.id}`}>
                      <Badge variant="secondary" className="hover:bg-accent cursor-pointer transition-colors">
                        {genre.name}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}

              {/* Actions — user interactions */}
              <div className="mt-6">
                <MovieActions
                  movieId={id}
                  movieTitle={movie.title}
                  trailer={trailer}
                  reactions={reactions}
                />
                <div className="mt-4 max-w-2xl">
                  <TitleExtras kind="movie" id={id} title={movie.title} />
                </div>
              </div>

              {/* Overview */}
              {movie.overview && (
                <div className="mt-6 max-w-2xl">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2">Overview</h2>
                  <p className="text-foreground leading-relaxed">{movie.overview}</p>
                </div>
              )}

              {/* Directors & writers */}
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-lg">
                {directors.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                      {directors.length === 1 ? "Director" : "Directors"}
                    </p>
                    {directors.map((d) => (
                      <Link key={d.id} href={`/people/${d.id}`} className="block text-sm hover:text-primary transition-colors">
                        {d.name}
                      </Link>
                    ))}
                  </div>
                )}
                {writers.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Writer</p>
                    {writers.slice(0, 2).map((w) => (
                      <Link key={`${w.id}-${w.job}`} href={`/people/${w.id}`} className="block text-sm hover:text-primary transition-colors">
                        {w.name}
                      </Link>
                    ))}
                  </div>
                )}
                {movie.status && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Status</p>
                    <p className="text-sm">{movie.status}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <FriendsOnTitle kind="movie" externalId={id} />
          <TitleDiscussion
            title={{ kind: "movie", id, name: movie.title, posterPath: movie.posterPath, year: movie.releaseDate?.slice(0, 4) }}
            allHref={`/movies/${id}/discussion`}
          />
          <TitleCommunity kind="movie" externalId={id} title={movie.title} />

          {/* Cast */}
          {movie.cast.length > 0 && (
            <section className="mt-12">
              <h2 className="text-xl font-semibold mb-4">Cast</h2>
              <HorizontalScroll>
                {movie.cast.map((person) => (
                  <Link
                    key={person.id}
                    href={`/people/${person.id}`}
                    className="shrink-0 w-24 group"
                  >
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

          {/* Similar movies */}
          {movie.similar.length > 0 && (
            <section className="mt-12">
              <h2 className="text-xl font-semibold mb-4">Similar Movies</h2>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
                {movie.similar.slice(0, 12).map((m) => (
                  <MediaCard
                    key={m.id}
                    id={m.id}
                    title={m.title}
                    posterPath={m.posterPath}
                    releaseDate={m.releaseDate}
                    rating={m.voteAverage}
                    mediaType="movie"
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
