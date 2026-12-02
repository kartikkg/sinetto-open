import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { CURSOR_PATTERN, FEED_START, getFeedBatch } from "@/lib/recommendations";
import { z } from "zod";

const querySchema = z.object({
  cursor: z.string().regex(CURSOR_PATTERN).default(FEED_START),
  size: z.coerce.number().int().min(1).max(48).default(24),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = new URL(req.url).searchParams;
  const parsed = querySchema.safeParse({
    cursor: params.get("cursor") ?? undefined,
    size: params.get("size") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
  }

  try {
    const batch = await getFeedBatch(session.user.id, parsed.data.cursor, parsed.data.size);
    return NextResponse.json(batch);
  } catch {
    return NextResponse.json({ error: "Failed to load recommendations" }, { status: 502 });
  }
}
