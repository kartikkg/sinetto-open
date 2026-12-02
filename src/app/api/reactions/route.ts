import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse, readJson } from "@/lib/api/http";
import { reactionKindSchema, reactionRefSchema } from "@/lib/community/reaction-kinds";
import { reactionSummary, setReaction } from "@/lib/community/reactions";
import { overLimit } from "@/lib/social/limits";
import { getViewer, requireUser } from "@/lib/social/viewer";

/** ?kind=movie&id=13, or ?kind=episode&id=1399&season=1&episode=3 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const ref = reactionRefSchema.safeParse({
    kind: q.get("kind"),
    id: q.get("id"),
    ...(q.get("kind") === "episode" ? { season: Number(q.get("season")), episode: Number(q.get("episode")) } : {}),
  });
  if (!ref.success) return NextResponse.json({ error: "What's this about?" }, { status: 400 });
  try {
    const viewer = await getViewer();
    return NextResponse.json(await reactionSummary(ref.data, viewer?.id ?? null));
  } catch (err) {
    return errorResponse(err, "Read reactions");
  }
}

const putSchema = z.object({ target: reactionRefSchema, reaction: reactionKindSchema.nullable() });

/** Sets the signed-in person's reaction to a film or episode; a null reaction clears it. */
export async function PUT(req: NextRequest) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  const limited = overLimit(viewer.id, "reaction");
  if (limited) return limited;
  try {
    const parsed = putSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Pick a reaction" }, { status: 400 });
    return NextResponse.json(await setReaction(viewer, parsed.data.target, parsed.data.reaction));
  } catch (err) {
    return errorResponse(err, "React");
  }
}
