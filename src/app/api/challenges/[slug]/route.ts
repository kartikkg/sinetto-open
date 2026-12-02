import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/http";
import { joinChallenge, leaveChallenge } from "@/lib/community/challenges";
import { requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ slug: string }> };

/** Joins a challenge (what's already been watched in its dates counts). */
export async function POST(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  try {
    const slug = (await params).slug;
    if (!/^[a-z0-9-]{1,60}$/.test(slug)) return NextResponse.json({ error: "That challenge doesn't exist" }, { status: 404 });
    await joinChallenge(viewer.id, slug);
    return NextResponse.json({ joined: true });
  } catch (err) {
    return errorResponse(err, "Join challenge");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  try {
    const slug = (await params).slug;
    if (/^[a-z0-9-]{1,60}$/.test(slug)) await leaveChallenge(viewer.id, slug);
    return NextResponse.json({ joined: false });
  } catch (err) {
    return errorResponse(err, "Leave challenge");
  }
}
