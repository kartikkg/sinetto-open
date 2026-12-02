import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse } from "@/lib/api/http";
import { requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

/** Deletes a review, with its likes and comments. Its author or a moderator. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    const review = await prisma.review.findUnique({ where: { id: (await params).id }, select: { id: true, userId: true } });
    if (!review || (review.userId !== viewer.id && !viewer.isAdmin)) {
      return NextResponse.json({ error: "Review not found" }, { status: 404 });
    }
    await prisma.review.delete({ where: { id: review.id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Delete review");
  }
}
