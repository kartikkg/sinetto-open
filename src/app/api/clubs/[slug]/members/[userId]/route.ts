import { NextRequest, NextResponse } from "next/server";
import { errorResponse, readJson } from "@/lib/api/http";
import { removeMember, roleInputSchema, setMemberRole } from "@/lib/community/clubs";
import { requireMember } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ slug: string; userId: string }> };

/** Makes someone a moderator or a member, hands them the club, or bans them. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  try {
    const parsed = roleInputSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Pick a role" }, { status: 400 });
    const { slug, userId } = await params;
    await setMemberRole(viewer, slug, userId, parsed.data.role);
    return NextResponse.json({ role: parsed.data.role });
  } catch (err) {
    return errorResponse(err, "Change club role");
  }
}

/** Removes someone from the club, or lifts their ban. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  try {
    const { slug, userId } = await params;
    await removeMember(viewer, slug, userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Remove club member");
  }
}
