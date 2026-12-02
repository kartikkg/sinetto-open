import { NextRequest, NextResponse, after } from "next/server";
import { errorResponse, readJson } from "@/lib/api/http";
import { refreshAchievements } from "@/lib/community/challenges";
import { loadPostView, postInputSchema } from "@/lib/community/posts";
import { createPost } from "@/lib/community/write";
import { overLimit } from "@/lib/social/limits";
import { requireMember } from "@/lib/social/viewer";

/** Posts something: a thought, a reply, a quote, about a title, a list or in a club. */
export async function POST(req: NextRequest) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "post");
  if (limited) return limited;
  try {
    const parsed = postInputSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid post" }, { status: 400 });
    const post = await createPost(viewer, parsed.data);
    after(() => refreshAchievements(viewer.id));
    return NextResponse.json({ post: await loadPostView(viewer, post.id) }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Create post");
  }
}
