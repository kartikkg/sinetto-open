import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse, isUniqueViolation } from "@/lib/api/http";
import * as activity from "@/lib/social/activity";
import { overLimit } from "@/lib/social/limits";
import { handle, notifySocial } from "@/lib/social/notify";
import { loadVisibleReview, reviewPath } from "@/lib/social/reviews";
import { getViewer, requireMember } from "@/lib/social/viewer";
import { likersOf } from "@/lib/social/likers";

type Ctx = { params: Promise<{ id: string }> };

const likes = (reviewId: string) => prisma.reviewLike.count({ where: { reviewId } });

/** Who liked the review, for anyone who can see it. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const viewer = await getViewer();
    const review = await loadVisibleReview((await params).id, viewer);
    if (!review) return NextResponse.json({ error: "Review not found" }, { status: 404 });
    return NextResponse.json({ users: await likersOf({ reviewId: review.id }, viewer) });
  } catch (err) {
    return errorResponse(err, "Review likes");
  }
}

export async function POST(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "like");
  if (limited) return limited;

  try {
    const review = await loadVisibleReview((await params).id, viewer);
    if (!review) return NextResponse.json({ error: "Review not found" }, { status: 404 });
    if (review.userId === viewer.id) return NextResponse.json({ error: "You can't like your own review" }, { status: 400 });

    const created = await prisma.reviewLike
      .create({ data: { userId: viewer.id, reviewId: review.id } })
      .then(() => true)
      .catch((err) => {
        if (isUniqueViolation(err)) return false;
        throw err;
      });
    if (created) {
      await activity.toggled(viewer.id, "LIKED_REVIEW", { reviewId: review.id }, true);
      await notifySocial({
        userId: review.userId,
        actorId: viewer.id,
        type: "LIKE",
        title: `${handle(viewer)} liked your review`,
        body: review.movie?.title ?? review.show?.name ?? "",
        linkUrl: reviewPath(review.id),
        repeat: "once",
      });
    }
    return NextResponse.json({ liked: true, likes: await likes(review.id) });
  } catch (err) {
    return errorResponse(err, "Like review");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;

  try {
    const reviewId = (await params).id;
    await prisma.reviewLike.deleteMany({ where: { userId: viewer.id, reviewId } });
    await activity.toggled(viewer.id, "LIKED_REVIEW", { reviewId }, false);
    return NextResponse.json({ liked: false, likes: await likes(reviewId) });
  } catch (err) {
    return errorResponse(err, "Unlike review");
  }
}
