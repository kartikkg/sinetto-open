import { APP_NAME } from "@/lib/brand";
import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import { Activity, Bookmark, Heart, ListVideo, Lock, MessageSquareText, MessagesSquare, Settings, Users } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { PUBLIC_USER_SELECT, canSeeActivity, canSeeWatchlist, profileVisibility } from "@/lib/social/access";
import { loadActivity } from "@/lib/social/feed";
import { coverPosters, LIST_COVER_ITEMS } from "@/lib/social/lists";
import { yearOf } from "@/lib/social/titles";
import { profilePath } from "@/lib/social/usernames";
import { getBlockedIds, getViewer } from "@/lib/social/viewer";
import { movieRowToCard, showRowToCard, type CardItem } from "@/lib/card-item";
import { NfGrid } from "@/components/netflix/nf-grid";
import { ActivityItem } from "@/components/social/activity-item";
import { EmptyState, ListCard, ReviewCard, UserRow } from "@/components/social/cards";
import { FollowButton, MoreMenu, ShareButton } from "@/components/social/social-buttons";
import { MessageUserButton } from "@/components/messages/message-dialogs";
import { UserAvatar } from "@/components/social/user-avatar";
import { Button } from "@/components/ui/button";
import { SlidingTabs } from "@/components/motion/sliding-tabs";
import { RollingNumber } from "@/components/motion/rolling-number";
import { getImageUrl } from "@/lib/tmdb-images";
import { loadAuthorPosts } from "@/lib/community/posts";
import { PostCard } from "@/components/community/post-card";
import { badgesOf } from "@/lib/community/badges";
import { refreshAchievements } from "@/lib/community/challenges";
import { BadgeStrip } from "@/components/community/badge-strip";

const TABS = [
  { key: "posts", label: "Posts", icon: MessagesSquare },
  { key: "activity", label: "Activity", icon: Activity },
  { key: "lists", label: "Lists", icon: ListVideo },
  { key: "reviews", label: "Reviews", icon: MessageSquareText },
  { key: "watchlist", label: "Watchlist", icon: Bookmark },
  { key: "favourites", label: "Favourites", icon: Heart },
  { key: "followers", label: "Followers", icon: Users },
  { key: "following", label: "Following", icon: Users },
] as const;
type Tab = (typeof TABS)[number]["key"];

interface Props {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ tab?: string; cursor?: string; replies?: string }>;
}

const loadUser = (username: string) =>
  prisma.user.findUnique({ where: { username: decodeURIComponent(username).toLowerCase() }, select: PUBLIC_USER_SELECT });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const user = await loadUser((await params).username);
  if (!user?.username || user.suspendedAt) return { title: "Profile", robots: { index: false } };
  const title = `${user.name ?? user.username} (@${user.username})`;
  const description = user.bio ?? `@${user.username}'s films, series, lists and reviews on ${APP_NAME}.`;
  return { title, description, openGraph: { type: "profile", title, description, siteName: APP_NAME }, twitter: { card: "summary_large_image", title, description } };
}

const MOVIE_FIELDS = { externalId: true, title: true, overview: true, posterPath: true, backdropPath: true, releaseDate: true, voteAverage: true } as const;
const SHOW_FIELDS = { externalId: true, name: true, overview: true, posterPath: true, backdropPath: true, firstAirDate: true, voteAverage: true, numberOfSeasons: true, status: true } as const;

export default async function ProfilePage({ params, searchParams }: Props) {
  const [{ username }, { tab: rawTab, cursor, replies: withReplies }] = await Promise.all([params, searchParams]);
  const viewer = await getViewer();
  const user = await loadUser(username);
  if (!user) notFound();

  const visibility = await profileVisibility(viewer, user);
  if (visibility === "unavailable") notFound();
  const own = viewer?.id === user.id;

  if (visibility === "blocked-by-viewer") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <UserAvatar user={{ name: null, username: user.username }} size="lg" />
        <h1 className="mt-4 text-2xl font-bold">@{user.username}</h1>
        <p className="mt-2 text-muted-foreground">You&apos;ve blocked this account.</p>
        <div className="mt-4 flex justify-center">
          <MoreMenu target="USER" targetId={user.id} blockUsername={user.username!} blocked />
        </div>
      </div>
    );
  }

  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : "posts";
  const activityVisible = canSeeActivity(viewer, user);
  const watchlistVisible = canSeeWatchlist(viewer, user);
  const listWhere = own ? { ownerId: user.id } : { ownerId: user.id, visibility: "PUBLIC" };

  // Your own profile is where you'd look for a badge you just earned, so it's always checked fresh.
  if (own) await refreshAchievements(user.id, { force: true });
  const [followers, following, listCount, reviewCount, filmsWatched, episodesWatched, viewerFollows, extras, badges] = await Promise.all([
    prisma.follow.count({ where: { followingId: user.id, follower: { suspendedAt: null } } }),
    prisma.follow.count({ where: { followerId: user.id, following: { suspendedAt: null } } }),
    prisma.list.count({ where: listWhere }),
    prisma.review.count({ where: { userId: user.id } }),
    activityVisible ? prisma.userMovie.count({ where: { userId: user.id, status: "COMPLETED" } }) : null,
    activityVisible ? prisma.episodeProgress.count({ where: { userId: user.id, watched: true } }) : null,
    viewer && !own ? prisma.follow.findUnique({ where: { followerId_followingId: { followerId: viewer.id, followingId: user.id } } }) : null,
    // Profile extras: a banner and pinned favourites.
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        bannerImage: true,
        profilePins: {
          orderBy: { position: "asc" },
          select: {
            movie: { select: { externalId: true, title: true, posterPath: true } },
            show: { select: { externalId: true, name: true, posterPath: true } },
          },
        },
      },
    }),
    // Badges tell how much someone watches, so they follow the activity setting.
    activityVisible ? badgesOf(user.id) : Promise.resolve([]),
  ]);
  const banner = extras?.bannerImage ?? null;
  const pins = (extras?.profilePins ?? []).flatMap((p) =>
    p.movie
      ? [{ href: `/movies/${p.movie.externalId}`, name: p.movie.title, posterPath: p.movie.posterPath }]
      : p.show
        ? [{ href: `/shows/${p.show.externalId}`, name: p.show.name, posterPath: p.show.posterPath }]
        : []
  );

  const tabHref = (key: Tab) => `${profilePath(user.username ?? username)}${key === "posts" ? "" : `?tab=${key}`}`;
  /** A tab's address with more query parameters. */
  const withQuery = (key: Tab, query: string) => `${tabHref(key)}${tabHref(key).includes("?") ? "&" : "?"}${query}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Lit by their banner, or else their first pinned favourite. */}
      <SetAmbient src={banner ?? ambientArt(null, pins.find((p) => p.posterPath)?.posterPath ?? null)} />
      {user.suspendedAt && (
        <p className="mb-6 rounded border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-300">This account is suspended. Only moderators can see it.</p>
      )}

      {banner && (
        // Our own route, not TMDB's CDN, so not through next/image's TMDB loader.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={banner} alt="" className="rise-in mb-6 aspect-[3/1] w-full rounded-2xl object-cover" />
      )}

      <header className="rise-in flex flex-col gap-5 sm:flex-row sm:items-center">
        <UserAvatar user={user} size="xl" className={banner ? "-mt-16 ring-4 ring-background sm:-mt-20" : undefined} />
        <div className="min-w-0 flex-1">
          <h1 className="flex min-w-0 items-center gap-3 text-3xl font-bold">
            <span className="truncate">{user.name || `@${user.username}`}</span>
          </h1>
          <p className="text-muted-foreground">@{user.username}</p>
          {user.bio && <p className="mt-2 max-w-2xl whitespace-pre-line break-words text-sm text-white/85">{user.bio}</p>}
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <Link href={tabHref("followers")} className="hover:underline">
              <strong>
                <RollingNumber value={followers} />
              </strong>{" "}
              <span className="text-muted-foreground">{followers === 1 ? "follower" : "followers"}</span>
            </Link>
            <Link href={tabHref("following")} className="hover:underline">
              <strong>{following}</strong> <span className="text-muted-foreground">following</span>
            </Link>
            {filmsWatched !== null && (
              <span>
                <strong>{filmsWatched}</strong> <span className="text-muted-foreground">{filmsWatched === 1 ? "film" : "films"}</span>
              </span>
            )}
            {episodesWatched !== null && (
              <span>
                <strong>{episodesWatched}</strong> <span className="text-muted-foreground">episodes</span>
              </span>
            )}
          </p>
          {badges.length > 0 && (
            <div className="mt-3">
              <BadgeStrip badges={badges} max={8} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {own ? (
            <Button variant="outline" asChild>
              <Link href="/settings#profile">
                <Settings className="h-4 w-4" /> Edit profile
              </Link>
            </Button>
          ) : (
            <>
              <FollowButton username={user.username!} following={!!viewerFollows} />
              {viewer?.username && !viewer.suspended && <MessageUserButton username={user.username!} />}
              {viewer && activityVisible && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/statistics/compare?with=${user.username}`} title="How your taste lines up">
                    <Users className="h-4 w-4" /> Taste match
                  </Link>
                </Button>
              )}
            </>
          )}
          <ShareButton path={profilePath(user.username!)} title={`@${user.username} on ${APP_NAME}`} />
          {viewer && !own && <MoreMenu target="USER" targetId={user.id} blockUsername={user.username!} blocked={false} />}
        </div>
      </header>

      {pins.length > 0 && (
        <section aria-label="Pinned favourites" className="mt-8">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Favourites</h2>
          <ul className="stagger grid max-w-xl grid-cols-4 gap-3">
            {pins.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="group block" title={p.name}>
                  <span className="relative block aspect-[2/3] overflow-hidden rounded-lg bg-secondary shadow-lg">
                    {p.posterPath && (
                      <Image src={getImageUrl(p.posterPath, "w185")} alt={p.name} fill sizes="140px" className="object-cover transition-transform duration-300 can-hover:group-hover:scale-105" />
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <SlidingTabs
        id="profile"
        label="Profile sections"
        variant="underline"
        className="mt-8"
        active={tab}
        items={TABS.map(({ key, label, icon: Icon }) => ({
          key,
          href: tabHref(key),
          label,
          icon: <Icon className="h-4 w-4" />,
          badge: key === "lists" ? <span className="text-xs text-muted-foreground">{listCount}</span> : key === "reviews" ? <span className="text-xs text-muted-foreground">{reviewCount}</span> : null,
        }))}
      />

      <div className="mt-6">
        {tab === "posts" && <PostsTab />}
        {tab === "activity" && <ActivityTab />}
        {tab === "lists" && <ListsTab />}
        {tab === "reviews" && <ReviewsTab />}
        {tab === "watchlist" && <TitlesTab kind="watchlist" />}
        {tab === "favourites" && <TitlesTab kind="favourites" />}
        {(tab === "followers" || tab === "following") && <PeopleTab direction={tab} />}
      </div>
    </div>
  );

  async function PostsTab() {
    const replies = withReplies === "1";
    const { posts, next } = await loadAuthorPosts(viewer, user!.id, { replies, cursor });
    const member = !!viewer?.username && !viewer.suspended;
    return (
      <>
        <div className="mb-2 flex gap-2 text-sm">
          <Link href={tabHref("posts")} aria-current={!replies ? "page" : undefined} className={!replies ? "font-semibold text-white" : "text-muted-foreground hover:text-white"}>
            Posts
          </Link>
          <span className="text-muted-foreground" aria-hidden>
            ·
          </span>
          <Link href={withQuery("posts", "replies=1")} aria-current={replies ? "page" : undefined} className={replies ? "font-semibold text-white" : "text-muted-foreground hover:text-white"}>
            Posts and replies
          </Link>
        </div>
        {posts.length === 0 ? (
          <EmptyState
            icon={MessagesSquare}
            title={own ? "You haven't posted yet" : "No posts yet"}
            body={own ? "Say what you're watching, ask for a recommendation, or start a discussion." : undefined}
          >
            {own && (
              <Button asChild>
                <Link href="/compose">Write a post</Link>
              </Button>
            )}
          </EmptyState>
        ) : (
          <>
            <ul className="stagger">
              {posts.map((p) => (
                <li key={p.id}>
                  <PostCard post={p} member={member} />
                </li>
              ))}
            </ul>
            {next && (
              <div className="mt-6 text-center">
                <Button variant="outline" asChild>
                  <Link href={withQuery("posts", `${replies ? "replies=1&" : ""}cursor=${next}`)}>Older posts</Link>
                </Button>
              </div>
            )}
          </>
        )}
      </>
    );
  }

  async function ActivityTab() {
    const { items, next } = await loadActivity(viewer, [user!.id], cursor);
    const hiddenNote = !activityVisible ? null : own && !user!.activityPublic ? "Only you can see what you watch and rate. Change this in Settings." : null;
    if (items.length === 0) {
      return (
        <EmptyState
          icon={Activity}
          title={own ? "Nothing here yet" : "No activity to show"}
          body={own ? "Watch, rate, review and make lists: it all shows up here." : !user!.activityPublic ? `@${user!.username} keeps what they watch private.` : undefined}
        />
      );
    }
    return (
      <>
        {hiddenNote && (
          <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
            <Lock className="h-4 w-4" /> {hiddenNote}
          </p>
        )}
        <ul className="stagger">{items.map((a) => <ActivityItem key={a.id} activity={a} />)}</ul>
        {next && (
          <div className="mt-6 text-center">
            <Button variant="outline" asChild>
              <Link href={withQuery("activity", `cursor=${next}`)}>Older activity</Link>
            </Button>
          </div>
        )}
      </>
    );
  }

  async function ListsTab() {
    const lists = await prisma.list.findMany({
      where: listWhere,
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: { id: true, title: true, visibility: true, items: LIST_COVER_ITEMS, _count: { select: { items: true, likes: true } } },
    });
    if (lists.length === 0) {
      return (
        <EmptyState icon={ListVideo} title={own ? "You haven't made a list yet" : "No public lists"} body={own ? "Group films and series any way you like: a top 10, a watch-party queue, comfort shows." : undefined}>
          {own && (
            <Button asChild>
              <Link href="/lists?new=1">Make a list</Link>
            </Button>
          )}
        </EmptyState>
      );
    }
    return (
      <div className="stagger grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
        {lists.map((l) => (
          <ListCard
            key={l.id}
            showOwner={false}
            list={{ id: l.id, title: l.title, visibility: l.visibility, posters: coverPosters(l.items), itemCount: l._count.items, likeCount: l._count.likes, owner: user! }}
          />
        ))}
      </div>
    );
  }

  async function ReviewsTab() {
    const reviews = await prisma.review.findMany({
      where: { userId: user!.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        movie: { select: { id: true, externalId: true, title: true, posterPath: true, releaseDate: true } },
        show: { select: { id: true, externalId: true, name: true, posterPath: true, firstAirDate: true } },
        _count: { select: { likes: true, comments: true } },
      },
    });
    if (reviews.length === 0) return <EmptyState icon={MessageSquareText} title="No reviews yet" body={own ? "Write one from any film or series page." : undefined} />;

    const ratings = await prisma.rating.findMany({ where: { userId: user!.id }, select: { movieId: true, showId: true, value: true } });
    const ratingFor = (movieId: string | null, showId: string | null) =>
      ratings.find((r) => (movieId ? r.movieId === movieId : r.showId === showId))?.value ?? null;

    return (
      <div className="stagger space-y-3">
        {reviews.map((r) => (
          <ReviewCard
            key={r.id}
            review={{
              id: r.id,
              content: r.content,
              containsSpoilers: r.containsSpoilers,
              createdAt: r.createdAt,
              rating: ratingFor(r.movieId, r.showId),
              likeCount: r._count.likes,
              commentCount: r._count.comments,
              author: user!,
              title: r.movie
                ? { href: `/movies/${r.movie.externalId}`, name: r.movie.title, posterPath: r.movie.posterPath, year: yearOf(r.movie.releaseDate) }
                : { href: `/shows/${r.show!.externalId}`, name: r.show!.name, posterPath: r.show!.posterPath, year: yearOf(r.show!.firstAirDate) },
            }}
          />
        ))}
      </div>
    );
  }

  async function TitlesTab({ kind }: { kind: "watchlist" | "favourites" }) {
    const visible = kind === "watchlist" ? watchlistVisible : activityVisible;
    if (!visible) {
      return <EmptyState icon={Lock} title={kind === "watchlist" ? "This watchlist is private" : "Favourites are private"} />;
    }
    const rows =
      kind === "watchlist"
        ? await prisma.watchlistItem.findMany({ where: { userId: user!.id }, orderBy: { addedAt: "desc" }, take: 200, select: { movie: { select: MOVIE_FIELDS }, show: { select: SHOW_FIELDS } } })
        : await prisma.favorite.findMany({
            where: { userId: user!.id, OR: [{ movieId: { not: null } }, { showId: { not: null } }] },
            orderBy: { createdAt: "desc" },
            take: 200,
            select: { movie: { select: MOVIE_FIELDS }, show: { select: SHOW_FIELDS } },
          });
    const cards = rows.map((r) => (r.movie ? movieRowToCard(r.movie) : r.show ? showRowToCard(r.show) : null)).filter((c): c is CardItem => !!c);
    if (cards.length === 0) return <EmptyState icon={kind === "watchlist" ? Bookmark : Heart} title={kind === "watchlist" ? "Nothing on the watchlist" : "No favourites yet"} />;
    return <NfGrid items={cards} />;
  }

  async function PeopleTab({ direction }: { direction: "followers" | "following" }) {
    // Blocks hide people from each other everywhere else, so not here either.
    const blocked = viewer ? [...(await getBlockedIds(viewer.id))] : [];
    const visible = { suspendedAt: null, id: { notIn: blocked } };
    const rows = await prisma.follow.findMany({
      where: direction === "followers" ? { followingId: user!.id, follower: visible } : { followerId: user!.id, following: visible },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        follower: { select: { id: true, name: true, username: true, image: true, bio: true } },
        following: { select: { id: true, name: true, username: true, image: true, bio: true } },
      },
    });
    const people = rows.map((r) => (direction === "followers" ? r.follower : r.following));
    if (people.length === 0) {
      return <EmptyState icon={Users} title={direction === "followers" ? "No followers yet" : "Not following anyone yet"} />;
    }
    const viewerFollowing = viewer
      ? new Set((await prisma.follow.findMany({ where: { followerId: viewer.id, followingId: { in: people.map((p) => p.id) } }, select: { followingId: true } })).map((f) => f.followingId))
      : new Set<string>();
    return (
      <div className="stagger grid gap-3 sm:grid-cols-2">
        {people.map((p) => (
          <UserRow
            key={p.id}
            user={p}
            action={viewer && viewer.id !== p.id && p.username ? <FollowButton size="sm" username={p.username} following={viewerFollowing.has(p.id)} /> : null}
          />
        ))}
      </div>
    );
  }
}

