import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { MessageSquareText, Star } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { coverPosters, LIST_COVER_ITEMS } from "@/lib/social/lists";
import { plural } from "@/lib/social/format";
import { getBlockedIds, getViewer } from "@/lib/social/viewer";
import { ListCard, ReviewCard } from "./cards";
import { ReviewEditor } from "./review-editor";
import { ToggleCountButton } from "./social-buttons";
import { Button } from "@/components/ui/button";

const REVIEWS_SHOWN = 12;

/**
 * The community around a film or series: its average member rating, reviews
 * (people you follow first, then the most liked), your own review, and
 * public lists it's on.
 */
export async function TitleCommunity({ kind, externalId, title }: { kind: "movie" | "tv"; externalId: string; title: string }) {
  const viewer = await getViewer();
  const stored =
    kind === "movie"
      ? await prisma.movie.findFirst({ where: { externalId, externalSource: "tmdb" }, select: { id: true } })
      : await prisma.tVShow.findFirst({ where: { externalId, externalSource: "tmdb" }, select: { id: true } });
  const titleWhere = stored ? (kind === "movie" ? { movieId: stored.id } : { showId: stored.id }) : null;
  const blocked = viewer ? [...(await getBlockedIds(viewer.id))] : [];
  const visibleAuthor = { username: { not: null }, suspendedAt: null, id: { notIn: blocked } };

  const [ratingStats, reviewTotal, reviews, mine, lists, followed] = titleWhere
    ? await Promise.all([
        prisma.rating.aggregate({ where: titleWhere, _avg: { value: true }, _count: { _all: true } }),
        prisma.review.count({ where: { ...titleWhere, user: visibleAuthor } }),
        prisma.review.findMany({
          where: { ...titleWhere, user: visibleAuthor, ...(viewer ? { userId: { not: viewer.id } } : {}) },
          orderBy: [{ likes: { _count: "desc" } }, { createdAt: "desc" }],
          take: 60,
          include: { user: { select: { id: true, name: true, username: true, image: true } }, _count: { select: { likes: true, comments: true } } },
        }),
        viewer ? prisma.review.findFirst({ where: { ...titleWhere, userId: viewer.id }, include: { _count: { select: { likes: true, comments: true } } } }) : null,
        prisma.list.findMany({
          where: { visibility: "PUBLIC", owner: visibleAuthor, items: { some: titleWhere } },
          orderBy: [{ likes: { _count: "desc" } }, { updatedAt: "desc" }],
          take: 6,
          select: { id: true, title: true, visibility: true, owner: { select: { name: true, username: true, image: true } }, items: LIST_COVER_ITEMS, _count: { select: { items: true, likes: true } } },
        }),
        viewer ? prisma.follow.findMany({ where: { followerId: viewer.id }, select: { followingId: true } }) : [],
      ])
    : [null, 0, [], null, [], []];

  const following = new Set(followed.map((f) => f.followingId));
  const shown = [...reviews].sort((a, b) => Number(following.has(b.userId)) - Number(following.has(a.userId))).slice(0, REVIEWS_SHOWN);
  const authorIds = shown.map((r) => r.userId).concat(viewer ? [viewer.id] : []);

  const [ratings, likedIds] = titleWhere
    ? await Promise.all([
        prisma.rating.findMany({ where: { ...titleWhere, userId: { in: authorIds } }, select: { userId: true, value: true } }),
        viewer ? prisma.reviewLike.findMany({ where: { userId: viewer.id, reviewId: { in: shown.map((r) => r.id) } }, select: { reviewId: true } }) : [],
      ])
    : [[], []];
  const ratingOf = new Map(ratings.map((r) => [r.userId, r.value]));
  const liked = new Set(likedIds.map((l) => l.reviewId));
  const average = ratingStats?._avg.value;
  const ratingCount = ratingStats?._count._all ?? 0;

  return (
    <section className="mt-12" aria-labelledby="community-heading">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="community-heading" className="flex items-center gap-2 text-xl font-semibold">
          <MessageSquareText className="h-5 w-5" /> Reviews
        </h2>
        {average && ratingCount >= 1 && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            <span className="font-semibold text-white">{(average / 2).toFixed(1)}</span> / 5 from {plural(ratingCount, `${APP_NAME} rating`)}
          </p>
        )}
      </div>

      <div className="stagger max-w-3xl space-y-3">
        {mine && viewer && (
          <ReviewCard
            review={{
              id: mine.id,
              content: mine.content,
              containsSpoilers: false,
              createdAt: mine.createdAt,
              rating: ratingOf.get(viewer.id) ?? null,
              likeCount: mine._count.likes,
              commentCount: mine._count.comments,
              author: { name: viewer.name ? `${viewer.name} (you)` : "You", username: viewer.username },
            }}
          />
        )}
        {viewer && !viewer.suspended && (
          <ReviewEditor kind={kind} id={externalId} title={title} existing={mine ? { id: mine.id, content: mine.content, containsSpoilers: mine.containsSpoilers } : null} canPost={!!viewer.username} />
        )}

        {shown.length === 0 && !mine ? (
          <p className="text-sm text-muted-foreground">No reviews yet{viewer ? ". Be the first." : "."}</p>
        ) : (
          shown.map((r) => (
            <ReviewCard
                key={r.id}
                review={{
                  id: r.id,
                  content: r.content,
                  containsSpoilers: r.containsSpoilers,
                  createdAt: r.createdAt,
                  rating: ratingOf.get(r.userId) ?? null,
                  likeCount: r._count.likes,
                  commentCount: r._count.comments,
                  author: r.user,
                }}
                action={viewer?.username ? <ToggleCountButton endpoint={`/api/reviews/${r.id}/like`} kind="like" active={liked.has(r.id)} count={r._count.likes} /> : undefined}
              />
          ))
        )}
        {/* `reviews` is capped, so the count comes from a count(), and the rest
            have a page of their own rather than being unreachable. */}
        {reviewTotal > shown.length + (mine ? 1 : 0) && (
          <Button variant="outline" asChild className="w-full">
            <Link href={`${kind === "movie" ? "/movies" : "/shows"}/${externalId}/reviews`}>See all {plural(reviewTotal, "review")}</Link>
          </Button>
        )}
      </div>

      {lists.length > 0 && (
        <div className="mt-10">
          <h3 className="mb-4 text-lg font-semibold">On these lists</h3>
          <div className="stagger grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
            {lists.map((l) => (
              <ListCard
                key={l.id}
                list={{ id: l.id, title: l.title, visibility: l.visibility, posters: coverPosters(l.items), itemCount: l._count.items, likeCount: l._count.likes, owner: l.owner }}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
