import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse } from "@/lib/api/http";
import { requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

/** Deletes a comment: its author, the owner of the list or review it's on, or a moderator. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    const comment = await prisma.comment.findUnique({
      where: { id: (await params).id },
      select: { id: true, authorId: true, list: { select: { ownerId: true } }, review: { select: { userId: true } } },
    });
    const allowed =
      comment &&
      (comment.authorId === viewer.id ||
        comment.list?.ownerId === viewer.id ||
        comment.review?.userId === viewer.id ||
        viewer.isAdmin);
    if (!allowed) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

    await prisma.comment.delete({ where: { id: comment.id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Delete comment");
  }
}
