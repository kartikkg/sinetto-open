import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/http";
import { joinClub, leaveClub } from "@/lib/community/clubs";
import { overLimit } from "@/lib/social/limits";
import { requireMember, requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "follow");
  if (limited) return limited;
  try {
    return NextResponse.json({ role: await joinClub(viewer, (await params).slug) });
  } catch (err) {
    return errorResponse(err, "Join club");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  try {
    await leaveClub(viewer, (await params).slug);
    return NextResponse.json({ role: null });
  } catch (err) {
    return errorResponse(err, "Leave club");
  }
}
