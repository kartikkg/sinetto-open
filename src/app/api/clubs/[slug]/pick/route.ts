import { NextRequest, NextResponse } from "next/server";
import { errorResponse, readJson } from "@/lib/api/http";
import { clearPick, pickInputSchema, setPick } from "@/lib/community/clubs";
import { requireMember } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ slug: string }> };

/** Sets this week's pick (the owner or a moderator). */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  try {
    const parsed = pickInputSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Pick a film or series" }, { status: 400 });
    const pick = await setPick(viewer, (await params).slug, parsed.data);
    return NextResponse.json({ weekOf: pick.weekOf });
  } catch (err) {
    return errorResponse(err, "Set club pick");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  try {
    await clearPick(viewer, (await params).slug);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Clear club pick");
  }
}
