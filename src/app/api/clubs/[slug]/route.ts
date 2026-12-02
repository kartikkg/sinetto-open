import { NextRequest, NextResponse } from "next/server";
import { errorResponse, readJson } from "@/lib/api/http";
import { clubInputSchema, deleteClub, updateClub } from "@/lib/community/clubs";
import { requireMember, requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ slug: string }> };

/** The owner edits the club's name, description and topic. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  try {
    const parsed = clubInputSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid club" }, { status: 400 });
    const club = await updateClub(viewer, (await params).slug, parsed.data);
    return NextResponse.json({ slug: club.slug });
  } catch (err) {
    return errorResponse(err, "Edit club");
  }
}

/** The owner (or a site moderator) deletes the club. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  try {
    await deleteClub(viewer, (await params).slug);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Delete club");
  }
}
