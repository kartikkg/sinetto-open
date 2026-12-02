import Link from "next/link";
import { MessagesSquare, Users } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { loadTitlePosts } from "@/lib/community/posts";
import { followingIds } from "@/lib/social/feed";
import { profilePath } from "@/lib/social/usernames";
import { getViewer } from "@/lib/social/viewer";
import { UserAvatar } from "@/components/social/user-avatar";
import { Button } from "@/components/ui/button";
import { Composer, type TitleChoice } from "./composer";
import { PostCard } from "./post-card";

const SHOWN = 5;

/**
 * The conversation about a film, a series or one episode: a box to post in
 * (already about this title) and the latest posts, with a page for the rest.
 */
export async function TitleDiscussion({
  title,
  allHref,
}: {
  /** What posts here are about; season and episode for an episode's discussion. */
  title: TitleChoice;
  /** Where "See the whole discussion" goes. */
  allHref: string;
}) {
  const viewer = await getViewer();
  const stored =
    title.kind === "movie"
      ? await prisma.movie.findFirst({ where: { externalId: title.id, externalSource: "tmdb" }, select: { id: true } })
      : await prisma.tVShow.findFirst({ where: { externalId: title.id, externalSource: "tmdb" }, select: { id: true } });
  const { posts, next } = stored
    ? await loadTitlePosts(
        viewer,
        title.kind === "movie" ? { movieId: stored.id } : { showId: stored.id, season: title.season, episode: title.episode },
        null,
        SHOWN
      )
    : { posts: [], next: null };
  const member = !!viewer?.username && !viewer.suspended;
  const own =
    title.kind === "movie"
      ? `/movies/${title.id}`
      : title.season !== undefined && title.episode !== undefined
        ? `/shows/${title.id}/season/${title.season}/episode/${title.episode}`
        : `/shows/${title.id}`;
  const about = title.episode !== undefined ? "this episode" : title.kind === "movie" ? "this film" : "this series";

  return (
    <section id="discussion" className="mt-12 scroll-mt-24" aria-labelledby="discussion-heading">
      <h2 id="discussion-heading" className="mb-4 flex items-center gap-2 text-xl font-semibold">
        <MessagesSquare className="h-5 w-5" /> Discussion
      </h2>
      <div className="max-w-3xl space-y-4">
        {member ? (
          <Composer fixedTitle={title} placeholder={`What did you think of ${about}?`} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {viewer ? (
              <>
                <Link href={`/join?next=${encodeURIComponent(allHref)}`} className="text-primary hover:underline">
                  Choose a username
                </Link>{" "}
                to join the discussion.
              </>
            ) : (
              <>
                <Link href={`/auth/signin?callbackUrl=${encodeURIComponent(allHref)}`} className="text-primary hover:underline">
                  Sign in
                </Link>{" "}
                to join the discussion.
              </>
            )}
          </p>
        )}
        {posts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No posts about {about} yet. Start the conversation.</p>
        ) : (
          <>
            <ul>
              {posts.map((p) => (
                <li key={p.id}>
                  <PostCard post={p} member={member} hideTitle={own} />
                </li>
              ))}
            </ul>
            {next && (
              <Button variant="outline" asChild className="w-full">
                <Link href={allHref}>See the whole discussion</Link>
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** "People you follow": who of them watched this, and how they rated it. */
export async function FriendsOnTitle({ kind, externalId }: { kind: "movie" | "tv"; externalId: string }) {
  const viewer = await getViewer();
  if (!viewer?.username) return null;
  const follows = await followingIds(viewer.id);
  if (follows.length === 0) return null;
  const stored =
    kind === "movie"
      ? await prisma.movie.findFirst({ where: { externalId, externalSource: "tmdb" }, select: { id: true } })
      : await prisma.tVShow.findFirst({ where: { externalId, externalSource: "tmdb" }, select: { id: true } });
  if (!stored) return null;

  const people = { id: { in: follows }, activityPublic: true };
  const [watchers, ratings] = await Promise.all([
    kind === "movie"
      ? prisma.userMovie.findMany({ where: { movieId: stored.id, status: "COMPLETED", user: people }, select: { user: { select: { id: true, username: true, name: true, image: true } } }, take: 50 })
      : prisma.episodeProgress
          .findMany({ where: { showId: stored.id, watched: true, user: people }, distinct: ["userId"], select: { user: { select: { id: true, username: true, name: true, image: true } } }, take: 50 }),
    prisma.rating.findMany({ where: { ...(kind === "movie" ? { movieId: stored.id } : { showId: stored.id }), user: people }, select: { userId: true, value: true } }),
  ]);
  if (watchers.length === 0 && ratings.length === 0) return null;
  const average = ratings.length ? ratings.reduce((s, r) => s + r.value, 0) / ratings.length / 2 : null;
  const shown = watchers.slice(0, 8);

  return (
    <section className="mt-8 rounded-2xl border border-border bg-card p-4" aria-labelledby="friends-heading">
      <h2 id="friends-heading" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        <Users className="h-4 w-4" aria-hidden /> People you follow
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {shown.length > 0 && (
          <span className="flex -space-x-2">
            {shown.map(({ user }) => (
              <Link key={user.id} href={profilePath(user.username!)} title={user.name || `@${user.username}`} className="rounded-full ring-2 ring-card">
                <UserAvatar user={user} size="sm" />
              </Link>
            ))}
          </span>
        )}
        <p className="text-sm">
          {watchers.length > 0 && (
            <>
              <span className="font-semibold">{watchers.length}</span> {kind === "movie" ? "watched it" : "watching or watched it"}
            </>
          )}
          {average !== null && (
            <>
              {watchers.length > 0 ? " · " : ""}
              average <span className="font-semibold text-amber-400">★ {average.toFixed(1)}</span> from {ratings.length === 1 ? "1 rating" : `${ratings.length} ratings`}
            </>
          )}
        </p>
      </div>
    </section>
  );
}
