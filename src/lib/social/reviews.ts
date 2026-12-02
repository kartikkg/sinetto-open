import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { PUBLIC_USER_SELECT } from "./access";
import { getBlockedIds, type Viewer } from "./viewer";

export const reviewBodySchema = z.string().trim().min(1, "Write something first").max(5000, "Keep reviews to 5000 characters");
export const commentBodySchema = z.string().trim().min(1, "Write something first").max(1000, "Keep comments to 1000 characters");

/**
 * A review the viewer is allowed to see: its author has a username, isn't
 * suspended (moderators still see them), and neither has blocked the other.
 */
export async function loadVisibleReview(reviewId: string, viewer: Viewer | null) {
  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    include: {
      user: { select: PUBLIC_USER_SELECT },
      movie: { select: { id: true, externalId: true, title: true, posterPath: true, backdropPath: true, releaseDate: true } },
      show: { select: { id: true, externalId: true, name: true, posterPath: true, backdropPath: true, firstAirDate: true } },
    },
  });
  if (!review) return null;
  if (viewer?.id === review.userId || viewer?.isAdmin) return review;
  if (!review.user.username || review.user.suspendedAt) return null;
  if (viewer && (await getBlockedIds(viewer.id)).has(review.userId)) return null;
  return review;
}

export type VisibleReview = NonNullable<Awaited<ReturnType<typeof loadVisibleReview>>>;

/** The rating the author gave the same title, shown alongside their review. */
export async function authorRating(review: { userId: string; movieId: string | null; showId: string | null }) {
  const rating = await prisma.rating.findFirst({
    where: { userId: review.userId, ...(review.movieId ? { movieId: review.movieId } : { showId: review.showId }) },
    select: { value: true },
  });
  return rating?.value ?? null;
}

export function reviewPath(id: string) {
  return `/reviews/${id}`;
}
