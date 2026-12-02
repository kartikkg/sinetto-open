import { APP_NAME } from "@/lib/brand";
import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageSquareText, Star } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { getImageUrl } from "@/lib/tmdb-images";
import { plural } from "@/lib/social/format";
import { getBlockedIds, getViewer } from "@/lib/social/viewer";
import { EmptyState, ReviewCard } from "./cards";
import { ToggleCountButton } from "./social-buttons";
import { Button } from "@/components/ui/button";
import { SlidingTabs } from "@/components/motion/sliding-tabs";

export const PER_PAGE = 20;

const SORTS = [
  { key: "liked", label: "Most liked" },
  { key: "new", label: "Newest" },
] as const;
type Sort = (typeof SORTS)[number]["key"];

export interface TitleRef {
  kind: "movie" | "tv";
  externalId: string;
  name: string;
  posterPath: string | null;
  year?: string;
}

/** The stored row for a TMDB title, or null when nobody has tracked it yet. */
export async function storedTitle(kind: "movie" | "tv", externalId: string) {
  return kind === "movie"
    ? prisma.movie.findFirst({ where: { externalId, externalSource: "tmdb" }, select: { id: true } })
    : prisma.tVShow.findFirst({ where: { externalId, externalSource: "tmdb" }, select: { id: true } });
}

/** How many members rated a title in each whole-star bucket, 5 down to 1. */
function histogram(values: number[]) {
  const buckets = [0, 0, 0, 0, 0];
  for (const v of values) buckets[Math.min(4, Math.max(0, Math.ceil(v / 2) - 1))]++;
  const most = Math.max(1, ...buckets);
  return buckets.map((count, i) => ({ stars: i + 1, count, share: count / most })).reverse();
}

/**
 * Every review of one film or series, most liked or newest first. The title
 * page shows only a first handful; this is where the rest live.
 */
export async function TitleReviewsPage({ title, sort: rawSort, page: rawPage }: { title: TitleRef; sort?: string; page?: string }) {
  const sort: Sort = SORTS.some((s) => s.key === rawSort) ? (rawSort as Sort) : "liked";
  const page = Math.max(1, Math.min(500, Number(rawPage) || 1));
  const viewer = await getViewer();
  const stored = await storedTitle(title.kind, title.externalId);
  const href = title.kind === "movie" ? `/movies/${title.externalId}` : `/shows/${title.externalId}`;

  const where = stored
    ? {
        ...(title.kind === "movie" ? { movieId: stored.id } : { showId: stored.id }),
        user: { username: { not: null }, suspendedAt: null, id: { notIn: viewer ? [...(await getBlockedIds(viewer.id))] : [] } },
      }
    : null;

  const [total, reviews, ratingValues] = where
    ? await Promise.all([
        prisma.review.count({ where }),
        prisma.review.findMany({
          where,
          orderBy: sort === "liked" ? [{ likes: { _count: "desc" } }, { createdAt: "desc" }] : [{ createdAt: "desc" }],
          skip: (page - 1) * PER_PAGE,
          take: PER_PAGE,
          include: { user: { select: { id: true, name: true, username: true, image: true } }, _count: { select: { likes: true, comments: true } } },
        }),
        prisma.rating.findMany({
          where: title.kind === "movie" ? { movieId: stored!.id } : { showId: stored!.id },
          select: { userId: true, value: true },
        }),
      ])
    : [0, [], []];

  // A page past the end is a wrong URL, not an empty shelf.
  if (page > 1 && reviews.length === 0) notFound();

  const likedIds =
    viewer && reviews.length
      ? (await prisma.reviewLike.findMany({ where: { userId: viewer.id, reviewId: { in: reviews.map((r) => r.id) } }, select: { reviewId: true } })).map((l) => l.reviewId)
      : [];
  const liked = new Set(likedIds);
  const ratingOf = new Map(ratingValues.map((r) => [r.userId, r.value]));
  const average = ratingValues.length ? ratingValues.reduce((n, r) => n + r.value, 0) / ratingValues.length : null;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const pageHref = (p: number) => `${href}/reviews?sort=${sort}${p > 1 ? `&page=${p}` : ""}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <SetAmbient src={ambientArt(null, title.posterPath ?? null)} />
      <Link href={href} className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to {title.name}
      </Link>

      <header className="flex gap-4">
        <Link href={href} className="relative hidden aspect-[2/3] w-24 shrink-0 overflow-hidden rounded bg-secondary sm:block">
          {title.posterPath && <Image src={getImageUrl(title.posterPath, "w185")} alt={title.name} fill sizes="96px" className="object-cover" />}
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-start gap-2 text-2xl font-bold sm:text-3xl">
            <MessageSquareText className="mt-1 h-6 w-6 shrink-0 text-primary sm:mt-1.5" />
            {/* Long titles wrap (up to two lines) rather than lose their end. */}
            <span className="line-clamp-2 min-w-0 break-words">Reviews of {title.name}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {plural(total, "review")}
            {title.year && ` · ${title.year}`}
          </p>

          {average !== null && (
            <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-3">
              <div>
                <p className="flex items-baseline gap-1.5">
                  <Star className="h-5 w-5 self-center fill-amber-400 text-amber-400" />
                  <span className="text-2xl font-bold">{(average / 2).toFixed(1)}</span>
                  <span className="text-sm text-muted-foreground">/ 5</span>
                </p>
                <p className="text-xs text-muted-foreground">{plural(ratingValues.length, `${APP_NAME} rating`)}</p>
              </div>
              <ul className="w-full max-w-xs space-y-1" aria-label="Ratings by star">
                {histogram(ratingValues.map((r) => r.value)).map(({ stars, count, share }, i) => (
                  <li key={stars} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="w-8 shrink-0 text-right tabular-nums">{stars}★</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                      <span className="grow-x block h-full rounded-full bg-amber-400/70" style={{ width: `${Math.round(share * 100)}%`, ["--i" as string]: i }} />
                    </span>
                    <span className="w-8 shrink-0 tabular-nums">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </header>

      {total > 1 && (
        <SlidingTabs id="review-sort" label="Sort reviews" className="mt-8" active={sort} items={SORTS.map((s) => ({ key: s.key, href: `${href}/reviews?sort=${s.key}`, label: s.label }))} />
      )}

      <div className="stagger mt-6 space-y-3">
        {reviews.length === 0 ? (
          <EmptyState icon={MessageSquareText} title="No reviews yet" body={`Be the first to write about ${title.name}.`}>
            <Button asChild>
              <Link href={href}>Go to {title.name}</Link>
            </Button>
          </EmptyState>
        ) : (
          reviews.map((r) => (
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
              action={
                viewer?.username && !viewer.suspended ? (
                  <ToggleCountButton endpoint={`/api/reviews/${r.id}/like`} kind="like" active={liked.has(r.id)} count={r._count.likes} disabled={r.userId === viewer.id} />
                ) : undefined
              }
            />
          ))
        )}
      </div>

      {pages > 1 && (
        <nav aria-label="Review pages" className="mt-8 flex items-center justify-between">
          {page > 1 ? (
            <Button variant="outline" asChild>
              <Link href={pageHref(page - 1)} rel="prev">
                Newer
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Button variant="outline" asChild>
              <Link href={pageHref(page + 1)} rel="next">
                Older
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
