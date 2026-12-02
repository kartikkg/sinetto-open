import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { formatDate } from "@/lib/utils";
import { getViewerTimeZone } from "@/lib/viewer-time-zone";
import { Film, Tv, Layers, Star } from "lucide-react";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const session = await auth();
  // A user id, not just a session object (see statistics/page.tsx).
  const userId = session?.user?.id;
  if (!userId) redirect("/auth/signin?callbackUrl=/profile");
  const timeZone = await getViewerTimeZone();
  const handle = await prisma.user.findUnique({ where: { id: userId }, select: { username: true } });
  if (handle?.username) redirect(`/u/${handle.username}`);

  const [user, moviesWatched, showsTracked, episodesWatched, ratings, recentHistory] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.userMovie.count({ where: { userId, status: "COMPLETED" } }),
    // Same rule as Statistics: a show counts once you've watched an episode of
    // it. Manual statuses alone left this at 0 for nearly everyone.
    prisma.episodeProgress.findMany({ where: { userId, watched: true }, distinct: ["showId"], select: { showId: true } }),
    prisma.episodeProgress.count({ where: { userId, watched: true } }),
    prisma.rating.findMany({ where: { userId } }),
    prisma.watchHistory.findMany({
      where: { userId },
      include: { movie: true, show: true, episode: true },
      orderBy: { watchedAt: "desc" },
      take: 10,
    }),
  ]);

  const avgRating = ratings.length > 0
    ? (ratings.reduce((s, r) => s + r.value, 0) / ratings.length).toFixed(1)
    : "N/A";

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Profile header */}
      <div className="flex items-center gap-6 mb-10">
        <div className="h-20 w-20 rounded-full bg-primary/20 flex items-center justify-center text-3xl font-bold text-primary">
          {user?.name?.charAt(0)?.toUpperCase() ?? "U"}
        </div>
        <div>
          <h1 className="text-2xl font-bold">{user?.name}</h1>
          <p className="text-muted-foreground text-sm">{user?.email}</p>
          <p className="text-xs text-muted-foreground mt-1">
            Member since {formatDate(user?.createdAt?.toISOString(), timeZone)}
          </p>
        </div>
      </div>

      <div className="mb-8 flex flex-wrap items-center gap-4 rounded-2xl border border-primary/30 bg-primary/5 p-5">
        <p className="flex-1 text-sm">
          <span className="font-semibold">Your profile is private.</span> Choose a username to share lists, write reviews and follow
          people.
        </p>
        <Link href="/join" className="rounded bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
          Join the community
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10">
        {[
          { label: "Movies", value: moviesWatched, icon: Film, color: "text-blue-400" },
          { label: "Shows", value: showsTracked.length, icon: Tv, color: "text-purple-400" },
          { label: "Episodes", value: episodesWatched, icon: Layers, color: "text-emerald-400" },
          { label: "Avg Rating", value: avgRating, icon: Star, color: "text-amber-400" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-5 text-center">
            <Icon className={`h-6 w-6 ${color} mx-auto mb-2`} />
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      {/* Recent activity */}
      <section>
        <h2 className="text-xl font-semibold mb-4">Recent Activity</h2>
        {recentHistory.length === 0 ? (
          <p className="text-muted-foreground text-sm">No activity yet. Start watching!</p>
        ) : (
          <div className="space-y-2">
            {recentHistory.map((entry) => (
              <div key={entry.id} className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card">
                <div className={`h-2 w-2 rounded-full ${entry.movie ? "bg-blue-400" : "bg-purple-400"}`} />
                <div className="flex-1 min-w-0">
                  {entry.movie && (
                    <p className="text-sm">
                      Watched <span className="font-medium">{entry.movie.title}</span>
                    </p>
                  )}
                  {entry.show && (
                    <p className="text-sm">
                      Watched <span className="font-medium">{entry.show.name}</span>
                      {entry.episode && (
                        <span className="text-muted-foreground">
                          {" "}S{String(entry.episode.seasonNumber).padStart(2, "0")}E{String(entry.episode.episodeNumber).padStart(2, "0")}
                        </span>
                      )}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">{formatDate(entry.watchedAt.toISOString(), timeZone)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
