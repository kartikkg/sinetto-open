import { NextRequest, NextResponse, after } from "next/server";
import { errorResponse, readJson } from "@/lib/api/http";
import { refreshAchievements } from "@/lib/community/challenges";
import { clubInputSchema, createClub, listClubs } from "@/lib/community/clubs";
import { overLimit } from "@/lib/social/limits";
import { requireMember } from "@/lib/social/viewer";

/** Clubs to browse, or those matching ?q= */
export async function GET(req: NextRequest) {
  try {
    return NextResponse.json({ clubs: await listClubs(req.nextUrl.searchParams.get("q")) });
  } catch (err) {
    return errorResponse(err, "List clubs");
  }
}

/** Starts a club, run by the member who starts it. */
export async function POST(req: NextRequest) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "club");
  if (limited) return limited;
  try {
    const parsed = clubInputSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid club" }, { status: 400 });
    const club = await createClub(viewer, parsed.data);
    after(() => refreshAchievements(viewer.id, { force: true }));
    return NextResponse.json({ slug: club.slug }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Start a club");
  }
}
