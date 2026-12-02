import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/http";
import { setRepost } from "@/lib/community/write";
import { overLimit } from "@/lib/social/limits";
import { requireMember } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

/** Shares someone's post with your followers, or takes the repost back. */
async function toggle(on: boolean, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "like");
  if (limited) return limited;
  try {
    return NextResponse.json({ reposted: on, reposts: await setRepost(viewer, (await params).id, on) });
  } catch (err) {
    return errorResponse(err, on ? "Repost" : "Undo repost");
  }
}

export const POST = (_req: NextRequest, ctx: Ctx) => toggle(true, ctx);
export const DELETE = (_req: NextRequest, ctx: Ctx) => toggle(false, ctx);
