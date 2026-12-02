import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/db/client";
import { errorResponse } from "@/lib/api/http";
import { overLimit } from "@/lib/social/limits";
import { requireUser } from "@/lib/social/viewer";

const MAX_BYTES = 10 * 1024 * 1024;
const WIDTH = 1500;
const HEIGHT = 500;

/**
 * Sets the profile banner. Like avatars, the upload is decoded and
 * re-encoded, here as a 1500×500 WebP, so only real images without their
 * location and camera metadata are ever stored or served.
 */
export async function POST(req: NextRequest) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  const limited = overLimit(viewer.id, "profile");
  if (limited) return limited;

  try {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64_000) {
      return NextResponse.json({ error: "That image is too large. Use one under 10 MB." }, { status: 413 });
    }
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Choose an image" }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: "That image is too large. Use one under 10 MB." }, { status: 413 });

    let data: Buffer;
    try {
      data = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000, animated: false })
        .rotate()
        .resize(WIDTH, HEIGHT, { fit: "cover", position: "attention" })
        .webp({ quality: 80 })
        .toBuffer();
    } catch {
      return NextResponse.json({ error: "That file isn't an image we can read. Try a JPEG, PNG or WebP." }, { status: 400 });
    }

    const saved = await prisma.profileBanner.upsert({
      where: { userId: viewer.id },
      create: { userId: viewer.id, data, mime: "image/webp" },
      update: { data, mime: "image/webp" },
      select: { updatedAt: true },
    });
    const bannerImage = `/api/banners/${viewer.id}?v=${saved.updatedAt.getTime()}`;
    await prisma.user.update({ where: { id: viewer.id }, data: { bannerImage } });
    return NextResponse.json({ bannerImage });
  } catch (err) {
    return errorResponse(err, "Banner upload");
  }
}

/** Removes the banner. */
export async function DELETE() {
  const { viewer, error } = await requireUser();
  if (error) return error;
  try {
    await prisma.$transaction([
      prisma.profileBanner.deleteMany({ where: { userId: viewer.id } }),
      prisma.user.update({ where: { id: viewer.id }, data: { bannerImage: null } }),
    ]);
    return NextResponse.json({ bannerImage: null });
  } catch (err) {
    return errorResponse(err, "Banner removal");
  }
}
