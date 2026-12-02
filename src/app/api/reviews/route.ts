import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import * as activity from "@/lib/social/activity";
import { overLimit } from "@/lib/social/limits";
import { resolveTitle, titleRefSchema } from "@/lib/social/lists";
import { reviewBodySchema } from "@/lib/social/reviews";
import { requireMember } from "@/lib/social/viewer";

const bodySchema = titleRefSchema.extend({
  content: reviewBodySchema,
  containsSpoilers: z.boolean().default(false),
});

/** Writes or rewrites the signed-in member's review of a film or series (one each). */
export async function PUT(req: NextRequest) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "review");
  if (limited) return limited;

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid review" }, { status: 400 });
    const { content, containsSpoilers } = parsed.data;

    const title = await resolveTitle(parsed.data);
    const where = "movieId" in title
      ? { userId_movieId: { userId: viewer.id, movieId: title.movieId } }
      : { userId_showId: { userId: viewer.id, showId: title.showId } };

    const review = await prisma.review.upsert({
      where,
      create: { userId: viewer.id, ...title, content, containsSpoilers },
      update: { content, containsSpoilers },
      select: { id: true, movieId: true, showId: true, content: true, containsSpoilers: true, createdAt: true, updatedAt: true },
    });
    await activity.reviewed(viewer.id, review);
    return NextResponse.json(review);
  } catch (err) {
    return errorResponse(err, "Save review");
  }
}
