import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { formatWatchTime } from "@/lib/utils";
import { DEFAULT_EPISODE_MINUTES, DEFAULT_MOVIE_MINUTES, getWrappedYears } from "@/lib/wrapped";
import { yearIn, yearRange } from "@/lib/time-zone";
import { getViewerTimeZone } from "@/lib/viewer-time-zone";
import { WrappedBanner } from "@/components/wrapped/wrapped-banner";
import { Film, Tv, Layers, Clock, Star, BarChart3, Users } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getInsights } from "@/lib/insights";
import { getViewer } from "@/lib/social/viewer";
import { InsightsView } from "@/components/extras/insights-view";
import { PeopleInsights, PeopleInsightsSkeleton } from "@/components/extras/people-insights";
import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";

export const metadata = { title: "Statistics" };

export default async function StatisticsPage() {
  const session = await auth();
  // Check for a user id, not just a session object: Auth.js can hand back a
  // populated object on configuration errors (GHSA-8fpg-xm3f-6cx3).
  const userId = session?.user?.id;
  if (!userId) redirect("/auth/signin?callbackUrl=/statistics");

  const [moviesWatched, trackedShows, episodesWatched, movies, watchedEpisodes, ratings] =
    await Promise.all([
      prisma.userMovie.count({ where: { userId, status: "COMPLETED" } }),
      // Shows are tracked by marking episodes, so count distinct shows there —
      // UserShow rows only exist for an explicit status change.
      prisma.episodeProgress.findMany({
        where: { userId, watched: true },
        distinct: ["showId"],
        select: { showId: true },
      }),
      prisma.episodeProgress.count({ where: { userId, watched: true } }),
      prisma.userMovie.findMany({
        where: { userId, status: "COMPLETED" },
        include: { movie: true },
      }),
      prisma.episodeProgress.findMany({
        where: { userId, watched: true },
        select: { episode: { select: { runtime: true } } },
      }),
      prisma.rating.findMany({ where: { userId } }),
    ]);

  const showsWatched = trackedShows.length;

  // Episodes count toward watch time too; fall back to typical lengths when
  // the provider didn't supply a runtime.
  const movieMinutes = movies.reduce((sum, um) => sum + (um.movie.runtime ?? DEFAULT_MOVIE_MINUTES), 0);
  const episodeMinutes = watchedEpisodes.reduce((sum, p) => sum + (p.episode.runtime ?? DEFAULT_EPISODE_MINUTES), 0);
  const totalWatchTimeMinutes = movieMinutes + episodeMinutes;
  const avgRating = ratings.length > 0
    ? ratings.reduce((s, r) => s + r.value, 0) / ratings.length
    : null;

  // The viewer's year, from their own New Year's Day.
  const timeZone = await getViewerTimeZone();
  const thisYear = yearIn(Date.now(), timeZone);
  const viewer = await getViewer();
  const [thisYearLogs, wrappedYears, insights] = await Promise.all([
    prisma.watchHistory.findMany({
      where: { userId, watchedAt: yearRange(thisYear, timeZone) },
      select: { movie: { select: { runtime: true } }, episode: { select: { runtime: true } } },
    }),
    getWrappedYears(userId, timeZone),
    getInsights(userId, timeZone),
  ]);
  const thisYearHistory = thisYearLogs.length;
  // Same estimates Wrapped uses, so the banner's hours match the story's.
  const thisYearMinutes = thisYearLogs.reduce(
    (sum, h) =>
      sum +
      (h.movie ? (h.movie.runtime ?? DEFAULT_MOVIE_MINUTES) : h.episode ? (h.episode.runtime ?? DEFAULT_EPISODE_MINUTES) : 0),
    0
  );

  const statCards = [
    { label: "Movies Watched", value: moviesWatched.toLocaleString(), icon: Film, color: "text-blue-400" },
    { label: "Shows Tracked", value: showsWatched.toLocaleString(), icon: Tv, color: "text-purple-400" },
    { label: "Episodes Watched", value: episodesWatched.toLocaleString(), icon: Layers, color: "text-emerald-400" },
    { label: "Total Watch Time", value: formatWatchTime(totalWatchTimeMinutes), icon: Clock, color: "text-amber-400" },
    { label: "Avg Rating", value: avgRating ? `${avgRating.toFixed(1)} / 10` : "N/A", icon: Star, color: "text-rose-400" },
    { label: `Watched in ${thisYear}`, value: thisYearHistory.toLocaleString(), icon: BarChart3, color: "text-cyan-400" },
  ];

  // Lit by the series you've spent the most time on.
  const topSeries = insights.topSeries.find((s) => s.posterPath);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <SetAmbient src={topSeries ? ambientArt(null, topSeries.posterPath) : null} />
      <div className="flex items-center gap-3 mb-8">
        <BarChart3 className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">Statistics</h1>
          <p className="text-muted-foreground text-sm">Your watching habits at a glance</p>
        </div>
      </div>

      <WrappedBanner years={wrappedYears} currentYear={thisYear} minutesThisYear={thisYearMinutes} />

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-12">
        {statCards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <Icon className={`h-6 w-6 ${color}`} />
            <div>
              <p className="text-2xl font-bold">{value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {episodesWatched + moviesWatched > 0 && (
        <section className="mb-12" aria-labelledby="insights-heading">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 id="insights-heading" className="text-xl font-semibold">
              Insights
            </h2>
            {viewer?.username && (
              <Link href="/statistics/compare" className="ml-auto inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-white">
                <Users className="h-4 w-4" /> Taste match with a friend
              </Link>
            )}
          </div>
          <InsightsView data={insights} />
          <Suspense fallback={<PeopleInsightsSkeleton />}>
            <PeopleInsights userId={userId} />
          </Suspense>
        </section>
      )}

      {/* Empty state for new users */}
      {moviesWatched === 0 && showsWatched === 0 && episodesWatched === 0 && (
        <div className="text-center py-12 rounded-2xl border border-border bg-card">
          <BarChart3 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold">No statistics yet</h2>
          <p className="text-muted-foreground mt-2 max-w-md mx-auto">
            Start watching movies and shows and tracking them here — your statistics will appear as you build up your watch history.
          </p>
        </div>
      )}
    </div>
  );
}
