import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import { notFound } from "next/navigation";
import Image from "next/image";
import { getEntertainmentProvider } from "@/lib/providers";
import { getProfileUrl } from "@/lib/tmdb-images";
import { formatDate } from "@/lib/utils";
import { MediaCard } from "@/components/cards/media-card";
import { Calendar, MapPin } from "lucide-react";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  try {
    const provider = getEntertainmentProvider();
    const person = await provider.getPerson(id);
    return { title: person.name };
  } catch {
    return { title: "Person" };
  }
}

export default async function PersonPage({ params }: Props) {
  const { id } = await params;

  let person;
  try {
    const provider = getEntertainmentProvider();
    person = await provider.getPerson(id);
  } catch {
    notFound();
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Lit by the best-known film they were in. */}
      <SetAmbient src={ambientArt(null, person.movieCredits.find((m) => m.posterPath)?.posterPath ?? null)} />
      <div className="flex flex-col sm:flex-row gap-8 mb-10">
        {/* Profile image */}
        <div className="shrink-0 mx-auto sm:mx-0">
          <div className="relative w-40 h-40 rounded-full overflow-hidden bg-secondary shadow-xl ring-2 ring-border">
            {person.profilePath ? (
              <Image
                src={getProfileUrl(person.profilePath, "w342")}
                alt={person.name}
                fill
                className="object-cover"
                sizes="160px"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-4xl font-bold text-muted-foreground">
                {person.name.charAt(0)}
              </div>
            )}
          </div>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <h1 className="text-3xl font-bold">{person.name}</h1>
          {person.knownForDepartment && (
            <p className="text-primary text-sm mt-1">{person.knownForDepartment}</p>
          )}

          <div className="flex flex-wrap gap-4 mt-3 text-sm text-muted-foreground">
            {person.birthday && (
              <span className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4" />
                Born {formatDate(person.birthday)}
              </span>
            )}
            {person.placeOfBirth && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4" />
                {person.placeOfBirth}
              </span>
            )}
          </div>

          {person.biography && (
            <div className="mt-4 max-w-2xl">
              <p className="text-sm leading-relaxed text-muted-foreground line-clamp-6">
                {person.biography}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Movie credits */}
      {person.movieCredits.length > 0 && (
        <section className="mb-10">
          <h2 className="text-xl font-semibold mb-4">Movies</h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
            {person.movieCredits.slice(0, 12).map((movie) => (
              <MediaCard
                key={movie.id}
                id={movie.id}
                title={movie.title}
                posterPath={movie.posterPath}
                releaseDate={movie.releaseDate}
                rating={movie.voteAverage}
                mediaType="movie"
              />
            ))}
          </div>
        </section>
      )}

      {/* TV credits */}
      {person.tvCredits.length > 0 && (
        <section>
          <h2 className="text-xl font-semibold mb-4">TV Shows</h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
            {person.tvCredits.slice(0, 12).map((show) => (
              <MediaCard
                key={show.id}
                id={show.id}
                title={show.name}
                posterPath={show.posterPath}
                releaseDate={show.firstAirDate}
                rating={show.voteAverage}
                mediaType="tv"
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
