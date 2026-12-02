import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/http";
import { loadPostView } from "@/lib/community/posts";
import { setLike } from "@/lib/community/write";
import { likersOf } from "@/lib/social/likers";
import { overLimit } from "@/lib/social/limits";
import { getViewer, requireMember } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

/** Who liked the post. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const viewer = await getViewer();
    const post = await loadPostView(viewer, (await params).id);
    if (!post || post.gone) return NextResponse.json({ error: "Post not found" }, { status: 404 });
    return NextResponse.json({ users: await likersOf({ postId: post.id }, viewer) });
  } catch (err) {
    return errorResponse(err, "Post likers");
  }
}

async function toggle(on: boolean, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "like");
  if (limited) return limited;
  try {
    return NextResponse.json({ liked: on, likes: await setLike(viewer, (await params).id, on) });
  } catch (err) {
    return errorResponse(err, on ? "Like post" : "Unlike post");
  }
}

export const POST = (_req: NextRequest, ctx: Ctx) => toggle(true, ctx);
export const DELETE = (_req: NextRequest, ctx: Ctx) => toggle(false, ctx);
