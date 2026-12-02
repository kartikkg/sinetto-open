import { APP_NAME } from "@/lib/brand";
import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { getImageUrl } from "@/lib/tmdb-images";
import { starText, timeAgo } from "@/lib/social/format";
import { authorRating, loadVisibleReview } from "@/lib/social/reviews";
import { yearOf } from "@/lib/social/titles";
import { getViewer } from "@/lib/social/viewer";
import { PersonLink } from "@/components/social/cards";
import { CommentsSection } from "@/components/social/comments";
import { DeleteButton, MoreMenu, ShareButton, SpoilerText, ToggleCountButton } from "@/components/social/social-buttons";
import { LikersButton } from "@/components/social/likers-button";
import { UserAvatar } from "@/components/social/user-avatar";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const review = await loadVisibleReview((await params).id, null);
  if (!review) return { title: "Review", robots: { index: false } };
  const name = review.movie?.title ?? review.show?.name;
  const title = `@${review.user.username}'s review of ${name}`;
  const description = review.containsSpoilers ? "Contains spoilers." : review.content.slice(0, 160);
  return { title, description, openGraph: { type: "article", title, description, siteName: APP_NAME }, twitter: { card: "summary_large_image", title, description } };
}

export default async function ReviewPage({ params }: Props) {
  const viewer = await getViewer();
  const review = await loadVisibleReview((await params).id, viewer);
  if (!review) notFound();

  const [rating, likes, liked] = await Promise.all([
    authorRating(review),
    prisma.reviewLike.count({ where: { reviewId: review.id } }),
    viewer ? prisma.reviewLike.findUnique({ where: { userId_reviewId: { userId: viewer.id, reviewId: review.id } } }) : null,
  ]);
  const own = viewer?.id === review.userId;
  const title = review.movie
    ? { href: `/movies/${review.movie.externalId}`, name: review.movie.title, poster: review.movie.posterPath, year: yearOf(review.movie.releaseDate) }
    : { href: `/shows/${review.show!.externalId}`, name: review.show!.name, poster: review.show!.posterPath, year: yearOf(review.show!.firstAirDate) };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <SetAmbient src={ambientArt(null, title.poster)} />
      <article className="flex gap-5">
        <Link href={title.href} className="relative hidden aspect-[2/3] w-28 shrink-0 overflow-hidden rounded bg-secondary shadow-lg sm:block">
          {title.poster && <Image src={getImageUrl(title.poster, "w342")} alt={title.name} fill sizes="112px" className="object-cover" />}
        </Link>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <UserAvatar user={review.user} size="xs" />
            Review by <PersonLink user={review.user} />
          </p>
          <h1 className="mt-2 text-2xl font-bold">
            <Link href={title.href} className="hover:underline">
              {title.name}
            </Link>{" "}
            {title.year && <span className="font-normal text-muted-foreground">{title.year}</span>}
          </h1>
          {rating && (
            <p className="mt-1 text-lg text-amber-400" aria-label={`${rating / 2} out of 5 stars`}>
              {starText(rating)}
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {timeAgo(review.createdAt)}
            {review.updatedAt.getTime() - review.createdAt.getTime() > 60_000 && " · edited"}
          </p>

          <div className="mt-5 text-[15px] leading-relaxed text-white/90">
            <SpoilerText text={review.content} spoiler={review.containsSpoilers && !own} />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <ToggleCountButton endpoint={`/api/reviews/${review.id}/like`} kind="like" active={!!liked} count={likes} disabled={own} />
            <LikersButton endpoint={`/api/reviews/${review.id}/like`} count={likes} />
            <ShareButton path={`/reviews/${review.id}`} title={`@${review.user.username} on ${title.name}`} />
            {(own || viewer?.isAdmin) && <DeleteButton endpoint={`/api/reviews/${review.id}`} confirmText="Delete this review? Its likes and comments go too." redirectTo={title.href} />}
            {own && (
              <Link href={`${title.href}#community-heading`} className="text-sm text-muted-foreground hover:text-white hover:underline">
                Edit on the {review.movie ? "film" : "series"} page
              </Link>
            )}
            {viewer && !own && <MoreMenu target="REVIEW" targetId={review.id} />}
          </div>
        </div>
      </article>

      <div className="mt-12">
        <CommentsSection viewer={viewer} parent={{ reviewId: review.id }} ownerId={review.userId} />
      </div>
    </div>
  );
}
