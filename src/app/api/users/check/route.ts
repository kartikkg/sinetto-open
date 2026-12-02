import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { clientIp, rateLimit } from "@/lib/api/rate-limit";
import { usernameSchema } from "@/lib/social/usernames";
import { getViewer } from "@/lib/social/viewer";

/** Whether a username is valid and free, for the form as someone types. */
export async function GET(req: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (!rateLimit(`username-check:${viewer.id}:${clientIp(req.headers)}`, 120, 60_000).ok) {
    return NextResponse.json({ error: "Too many checks" }, { status: 429 });
  }

  const parsed = usernameSchema.safeParse(req.nextUrl.searchParams.get("username") ?? "");
  if (!parsed.success) return NextResponse.json({ available: false, error: parsed.error.issues[0]?.message });

  const taken = await prisma.user.findUnique({ where: { username: parsed.data }, select: { id: true } });
  const available = !taken || taken.id === viewer.id;
  return NextResponse.json({ available, username: parsed.data, error: available ? undefined : "That username is taken" });
}
