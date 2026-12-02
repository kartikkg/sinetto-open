import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import { getViewer } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({ suspended: z.boolean() });

/** Suspends or restores a user. Moderators only. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) return NextResponse.json({ error: "Not found" }, { status: 404 });

  try {
    const id = (await params).id;
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    if (id === viewer.id) return NextResponse.json({ error: "You can't suspend yourself" }, { status: 400 });

    const user = await prisma.user.update({
      where: { id },
      data: { suspendedAt: parsed.data.suspended ? new Date() : null },
      select: { id: true, suspendedAt: true },
    });
    return NextResponse.json({ suspended: !!user.suspendedAt });
  } catch (err) {
    return errorResponse(err, "Suspend user");
  }
}
