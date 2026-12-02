import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/http";
import { loadPostView } from "@/lib/community/posts";
import { deletePost } from "@/lib/community/write";
import { getViewer, requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const post = await loadPostView(await getViewer(), (await params).id);
    if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
    return NextResponse.json({ post });
  } catch (err) {
    return errorResponse(err, "Read post");
  }
}

/** The author deletes their post; a moderator takes one down. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  try {
    return NextResponse.json({ result: await deletePost(viewer, (await params).id) });
  } catch (err) {
    return errorResponse(err, "Delete post");
  }
}
