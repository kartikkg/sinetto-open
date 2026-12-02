import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";

type Ctx = { params: Promise<{ userId: string }> };

/** A profile banner. Versioned URLs (?v=) never change, so it's cached for a year. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { userId } = await params;
  if (!/^[\w-]{1,40}$/.test(userId)) return new NextResponse(null, { status: 404 });

  const banner = await prisma.profileBanner.findUnique({ where: { userId }, select: { data: true, mime: true } });
  if (!banner) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(banner.data), {
    headers: {
      "Content-Type": banner.mime,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
