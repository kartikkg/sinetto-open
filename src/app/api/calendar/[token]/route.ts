import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/api/rate-limit";
import { calendarForToken } from "@/lib/calendar-feed";
import { APP_SLUG } from "@/lib/brand";

type Ctx = { params: Promise<{ token: string }> };

/**
 * The calendar feed a calendar app subscribes to. The token in the URL is the
 * only credential, so unknown tokens look exactly like missing pages.
 */
export async function GET(req: NextRequest, { params }: Ctx) {
  const raw = (await params).token.replace(/\.ics$/, "");
  if (!/^[\w-]{20,64}$/.test(raw)) return new NextResponse(null, { status: 404 });
  // Calendar apps poll every few hours; this is generous and stops hammering.
  if (!rateLimit(`calendar:${raw}`, 30, 60 * 60_000).ok) return new NextResponse("Too many requests", { status: 429 });

  const body = await calendarForToken(raw, process.env.AUTH_URL ?? req.nextUrl.origin);
  if (body === null) return new NextResponse(null, { status: 404 });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${APP_SLUG}.ics"`,
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
    },
  });
}
