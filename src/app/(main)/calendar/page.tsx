import { auth } from "@/lib/auth";
import { getEntertainmentProvider } from "@/lib/providers";
import { Suspense } from "react";
import { Calendar as CalendarIcon, CalendarClock, Clapperboard } from "lucide-react";
import { getUpcomingForUser } from "@/lib/upcoming";
import { UpcomingSchedule } from "@/components/tracking/upcoming-schedule";
import { formatDate, daysUntil, formatCountdown } from "@/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { getImageUrl } from "@/lib/tmdb-images";
import { todayKey } from "@/lib/time-zone";
import { getViewerTimeZone } from "@/lib/viewer-time-zone";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Calendar" };


async function UpcomingMovies() {
  // "Today", "Tomorrow" and what's already out depend on the viewer's date.
  const today = todayKey(await getViewerTimeZone());
  try {
    const provider = getEntertainmentProvider();
    const data = await provider.getUpcomingMovieReleases(today);
    // TMDB ranks them by popularity; a calendar reads soonest first.
    const movies = data.results
      .slice(0, 20)
      .flatMap((movie) => {
        const days = daysUntil(movie.releaseDate, today);
        return days === null || days < 0 ? [] : [{ movie, days }];
      })
      .sort((a, b) => a.days - b.days);

    if (movies.length === 0) {
      return (
        <section>
          <h2 className="text-xl font-semibold mb-4">Upcoming Movies</h2>
          <div className="rounded border border-white/10 bg-white/[0.03] p-6 text-center">
            <Clapperboard className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">No release dates announced yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Movies coming out in the next few months will appear here once they&apos;re scheduled.
            </p>
            <Link href="/movies" className="mt-3 inline-block text-sm text-white hover:underline">
              Browse movies →
            </Link>
          </div>
        </section>
      );
    }

    return (
      <section>
        <h2 className="text-xl font-semibold mb-4">Upcoming Movies</h2>
        <div className="space-y-2">
          {movies.map(({ movie, days }) => (
            <Link
              key={movie.id}
              href={`/movies/${movie.id}`}
              className="flex items-center gap-4 p-3 rounded-xl border border-border bg-card hover:bg-accent/50 transition-colors group"
            >
              <div className="relative w-10 h-14 rounded-lg overflow-hidden bg-secondary shrink-0">
                {movie.posterPath && (
                  <Image
                    src={getImageUrl(movie.posterPath, "w92")}
                    alt={movie.title}
                    fill
                    className="object-cover"
                    sizes="40px"
                  />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm group-hover:text-primary transition-colors">{movie.title}</p>
                <p className="text-xs text-muted-foreground">{formatDate(movie.releaseDate)}</p>
              </div>
              <Badge variant={days <= 7 ? "success" : "secondary"} className="shrink-0">
                {formatCountdown(movie.releaseDate, today)}
              </Badge>
            </Link>
          ))}
        </div>
      </section>
    );
  } catch {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Couldn&apos;t load upcoming releases right now.
      </p>
    );
  }
}

/** Episodes coming up on the shows this user tracks. */
async function MyUpcoming() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const entries = await getUpcomingForUser();

  if (entries.length === 0) {
    return (
      <section className="mb-12 rounded border border-white/10 bg-white/[0.03] p-6 text-center">
        <CalendarClock className="mx-auto h-8 w-8 text-muted-foreground" />
        <h2 className="mt-3 font-semibold">Nothing scheduled on your shows</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Track a returning series and its next episode will appear here with the air date.
        </p>
        <Link href="/shows" className="mt-3 inline-block text-sm text-white hover:underline">
          Browse TV shows →
        </Link>
      </section>
    );
  }

  return (
    <div className="mb-12">
      <UpcomingSchedule entries={entries} />
    </div>
  );
}

export default async function CalendarPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center gap-3 mb-8">
        <CalendarIcon className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">Calendar</h1>
          <p className="text-muted-foreground text-sm">Upcoming releases and episodes</p>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="mb-12 space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 skeleton rounded" />
            ))}
          </div>
        }
      >
        <MyUpcoming />
      </Suspense>

      <Suspense fallback={
        <div className="space-y-2">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-16 skeleton rounded-xl" />
          ))}
        </div>
      }>
        <UpcomingMovies />
      </Suspense>
    </div>
  );
}
