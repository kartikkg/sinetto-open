import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import Image from "next/image";
import { Hash, MessageSquareText, Trophy, UserPlus, Users, UsersRound } from "lucide-react";
import { loadChallenges, refreshAchievements } from "@/lib/community/challenges";
import { clubsOf, listClubs } from "@/lib/community/clubs";
import { loadTimeline, trendingTags, trendingTitles } from "@/lib/community/posts";
import { peopleToFollow } from "@/lib/community/people";
import type { Viewer } from "@/lib/social/viewer";
import { getImageUrl } from "@/lib/tmdb-images";
import { ActivityItem } from "@/components/social/activity-item";
import { EmptyState, UserRow } from "@/components/social/cards";
import { FollowButton } from "@/components/social/social-buttons";
import { SlidingTabs } from "@/components/motion/sliding-tabs";
import { Button } from "@/components/ui/button";
import { ChallengeCard } from "./challenge-card";
import { ClubCard } from "./club-card";
import { Composer } from "./composer";
import { PostCard } from "./post-card";

const TABS = [
  { key: "following", label: "Following" },
  { key: "everyone", label: "Everyone" },
] as const;
export type TimelineTab = (typeof TABS)[number]["key"];

/**
 * The community timeline: a box to post in, then what people you follow are
 * saying and watching (or everyone's posts), with what's being talked about
 * alongside. The signed-in home page and /feed.
 */
export async function SocialHome({
  viewer,
  tab: requested,
  cursor,
  basePath,
  top,
}: {
  viewer: Viewer | null;
  tab?: string;
  cursor?: string;
  /** Where the tabs and "older" link point: "/" or "/feed". */
  basePath: string;
  /** Shown above the composer (Continue watching, on the home page). */
  top?: React.ReactNode;
}) {
  const member = !!viewer?.username && !viewer.suspended;
  const tab: TimelineTab = requested === "everyone" || requested === "following" ? requested : member ? "following" : "everyone";
  const [{ items, next }, tags, titles, people] = await Promise.all([
    loadTimeline(viewer, tab === "following" && viewer ? "following" : "everyone", cursor),
    trendingTags(8),
    trendingTitles(5),
    member ? peopleToFollow(viewer!, 5) : Promise.resolve([]),
  ]);
  if (viewer) await refreshAchievements(viewer.id);
  const [challenges, yourClubs] = await Promise.all([loadChallenges(viewer?.id ?? null), viewer ? clubsOf(viewer.id, 3) : Promise.resolve([])]);
  // Challenges you're working on; otherwise a couple to try.
  const going = challenges.filter((c) => c.joined && !c.completedAt && c.state === "on");
  const shownChallenges = going.length ? going.slice(0, 3) : challenges.filter((c) => !c.joined && c.state === "on").slice(0, 2);
  const clubs = yourClubs.length ? yourClubs : await listClubs(null, 3);
  const href = (t: TimelineTab, c?: string) => `${basePath}?tab=${t}${c ? `&cursor=${c}` : ""}`;

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:px-8">
      <div className="min-w-0 space-y-5">
        {top}
        <h1 className="sr-only">Home</h1>
        {member ? (
          <Composer />
        ) : viewer ? (
          <div className="rounded-2xl border border-border bg-card p-5 text-sm">
            <p className="font-semibold">Join the conversation</p>
            <p className="mt-1 text-muted-foreground">Choose a username to post, reply and follow people. What you track stays private until you do.</p>
            <Button asChild size="sm" className="mt-3">
              <Link href={`/join?next=${basePath}`}>Choose a username</Link>
            </Button>
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card p-5 text-sm">
            <p className="font-semibold">Talk films and series with people who love them</p>
            <p className="mt-1 text-muted-foreground">Share what you&apos;re watching, discuss episodes, join clubs and follow people with great taste.</p>
            <div className="mt-3 flex gap-2">
              <Button asChild size="sm">
                <Link href="/auth/signup">Join {APP_NAME}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/auth/signin?callbackUrl=${basePath}`}>Sign in</Link>
              </Button>
            </div>
          </div>
        )}

        <SlidingTabs id="timeline" label="Timeline" active={tab} items={TABS.map((t) => ({ key: t.key, href: href(t.key), label: t.label }))} />

        {items.length === 0 ? (
          <EmptyState
            icon={Users}
            title={tab === "following" ? "Nothing from people you follow yet" : "No posts yet"}
            body={tab === "following" ? "Follow a few people, or post something yourself, and it'll fill up." : "Be the first to say something."}
          >
            {tab === "following" && (
              <Button variant="outline" asChild>
                <Link href={href("everyone")}>See what everyone&apos;s saying</Link>
              </Button>
            )}
          </EmptyState>
        ) : (
          <>
            <ul className="stagger">
              {items.map((item) =>
                item.kind === "post" ? (
                  <li key={item.key}>
                    <PostCard post={item.post} member={member} repostedBy={item.repostedBy} />
                  </li>
                ) : (
                  <ActivityItem key={item.key} activity={item.activity} />
                )
              )}
            </ul>
            {next && (
              <div className="text-center">
                <Button variant="outline" asChild>
                  <Link href={href(tab, next)}>Older</Link>
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <aside className="space-y-8">
        {titles.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              <MessageSquareText className="h-4 w-4" aria-hidden /> Being talked about
            </h2>
            <ul className="space-y-2">
              {titles.map(({ title, posts }) => (
                <li key={title.href}>
                  <Link href={`${title.href}#discussion`} className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-white/5">
                    <span className="relative h-12 w-8 shrink-0 overflow-hidden rounded bg-secondary">
                      {title.posterPath && <Image src={getImageUrl(title.posterPath, "w92")} alt="" fill sizes="32px" className="object-cover" />}
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="block truncate font-medium">{title.name}</span>
                      <span className="text-xs text-muted-foreground">{posts === 1 ? "1 post" : `${posts} posts`} this week</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {tags.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              <Hash className="h-4 w-4" aria-hidden /> Trending tags
            </h2>
            <ul className="flex flex-wrap gap-2">
              {tags.map((t) => (
                <li key={t.tag}>
                  <Link href={`/tags/${encodeURIComponent(t.tag)}`} className="inline-flex items-center rounded-full bg-white/10 px-3 py-1.5 text-sm hover:bg-white/15">
                    #{t.tag}
                    <span className="ml-1.5 text-xs text-muted-foreground">{t.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {shownChallenges.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              <Trophy className="h-4 w-4" aria-hidden /> {going.length ? "Your challenges" : "Challenges"}
            </h2>
            <div className="space-y-2">
              {shownChallenges.map((c) => (
                <Link key={c.slug} href="/challenges" className="block rounded-xl transition-opacity hover:opacity-90">
                  <ChallengeCard challenge={c} signedIn={!!viewer} compact />
                </Link>
              ))}
            </div>
            <Link href="/challenges" className="mt-2 inline-block text-xs text-primary hover:underline">
              {going.length ? "All challenges" : "See all and join"}
            </Link>
          </section>
        )}
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <UsersRound className="h-4 w-4" aria-hidden /> {yourClubs.length ? "Your clubs" : "Clubs"}
          </h2>
          {clubs.length > 0 ? (
            <div className="space-y-2">
              {clubs.map((c) => (
                <ClubCard key={c.slug} club={c} compact />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No clubs yet. Start one about the films you love, and pick a watch for each week.</p>
          )}
          <Link href="/clubs" className="mt-2 inline-block text-xs text-primary hover:underline">
            {yourClubs.length ? "All clubs" : clubs.length ? "Find a club" : "Start a club"}
          </Link>
        </section>
        {people.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              <UserPlus className="h-4 w-4" aria-hidden /> People to follow
            </h2>
            <div className="space-y-2">
              {people.map((p) => (
                <UserRow key={p.id} user={p} followers={p._count.followers} action={<FollowButton size="sm" username={p.username!} following={false} />} />
              ))}
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}
