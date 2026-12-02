import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";

type Ctx = { params: Promise<{ userId: string }> };

/**
 * An uploaded profile photo. The URL carries a version (?v=), so a response
 * never changes and can be cached for a year; a new upload gets a new URL.
 */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { userId } = await params;
  if (!/^[\w-]{1,40}$/.test(userId)) return new NextResponse(null, { status: 404 });

  const avatar = await prisma.avatarImage.findUnique({ where: { userId }, select: { data: true, mimeType: true } });
  if (!avatar) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(avatar.data), {
    headers: {
      "Content-Type": avatar.mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
