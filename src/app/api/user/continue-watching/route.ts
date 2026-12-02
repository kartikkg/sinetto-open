import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getResumable } from "@/lib/tracking/resumable";

/**
 * The signed-in person's Continue Watching row. Fetched by the browser so
 * Discover, where it's shown, can stay one cached page for everyone.
 */
export async function GET() {
  const session = await auth();
  const headers = { "Cache-Control": "private, no-store" };
  if (!session?.user?.id) return NextResponse.json({ items: [] }, { headers });
  try {
    return NextResponse.json({ items: await getResumable(session.user.id, 12) }, { headers });
  } catch (err) {
    console.error("Continue Watching failed", err);
    return NextResponse.json({ items: [] }, { headers });
  }
}
