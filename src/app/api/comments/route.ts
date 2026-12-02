import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import { overLimit } from "@/lib/social/limits";
import { listForAction } from "@/lib/social/list-route";
import { handle, notifySocial } from "@/lib/social/notify";
import { commentBodySchema, loadVisibleReview, reviewPath } from "@/lib/social/reviews";
import { getBlockedIds, requireMember } from "@/lib/social/viewer";

const bodySchema = z
  .object({
    listId: z.string().max(40).optional(),
    reviewId: z.string().max(40).optional(),
    /** Replying to this comment. */
    parentId: z.string().max(40).optional(),
    body: commentBodySchema,
  })
  .refine((b) => !!b.listId !== !!b.reviewId, "Comment on a list or a review");

/**
 * Comments on a list or review the member can see, or replies to a comment
 * there. The owner of the list or review is notified, and for a reply, the
 * person replied to.
 */
export async function POST(req: NextRequest) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "comment");
  if (limited) return limited;

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid comment" }, { status: 400 });
    const { listId, reviewId, body } = parsed.data;

    let ownerId: string;
    let linkUrl: string;
    let subject: string;
    if (listId) {
      const { found, error: denied } = await listForAction(listId, viewer, "view");
      if (denied) return denied;
      ownerId = found.list.ownerId;
      linkUrl = `/lists/${found.list.id}`;
      subject = `your list “${found.list.title}”`;
    } else {
      const review = await loadVisibleReview(reviewId!, viewer);
      if (!review) return NextResponse.json({ error: "Review not found" }, { status: 404 });
      ownerId = review.userId;
      linkUrl = reviewPath(review.id);
      subject = `your review of ${review.movie?.title ?? review.show?.name}`;
    }

    // Replies are one level deep: replying to a reply joins the same thread.
    let parent: { id: string; authorId: string } | null = null;
    if (parsed.data.parentId) {
      const target = await prisma.comment.findFirst({
        where: { id: parsed.data.parentId, listId: listId ?? null, reviewId: reviewId ?? null },
        select: { id: true, parentId: true, authorId: true },
      });
      if (!target || (await getBlockedIds(viewer.id)).has(target.authorId)) {
        return NextResponse.json({ error: "That comment is no longer there" }, { status: 404 });
      }
      parent = { id: target.parentId ?? target.id, authorId: target.authorId };
    }

    const comment = await prisma.comment.create({
      data: { authorId: viewer.id, listId: listId ?? null, reviewId: reviewId ?? null, parentId: parent?.id ?? null, body },
      select: { id: true, body: true, createdAt: true, parentId: true },
    });

    const excerpt = body.length > 140 ? `${body.slice(0, 137)}…` : body;
    const anchor = `${linkUrl}#comment-${comment.id}`;
    if (parent && parent.authorId !== ownerId) {
      await notifySocial({ userId: parent.authorId, actorId: viewer.id, type: "COMMENT", title: `${handle(viewer)} replied to your comment`, body: excerpt, linkUrl: anchor, repeat: "always" });
    }
    await notifySocial({
      userId: ownerId,
      actorId: viewer.id,
      type: "COMMENT",
      title: parent && parent.authorId === ownerId ? `${handle(viewer)} replied to your comment` : `${handle(viewer)} commented on ${subject}`,
      body: excerpt,
      linkUrl: anchor,
      repeat: "always",
    });
    return NextResponse.json(comment, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Comment");
  }
}
