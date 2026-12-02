import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/db/client";
import { errorResponse } from "@/lib/api/http";
import { overLimit } from "@/lib/social/limits";
import { requireUser } from "@/lib/social/viewer";

const MAX_BYTES = 8 * 1024 * 1024;
const SIZE = 256;

/**
 * Sets the signed-in user's profile photo. Whatever is uploaded is decoded
 * and re-encoded as a 256×256 WebP, which also drops location, camera and any
 * other metadata, and means only real images are ever stored or served.
 * User.image then points at it, so it shows everywhere avatars appear.
 */
export async function POST(req: NextRequest) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  const limited = overLimit(viewer.id, "profile");
  if (limited) return limited;

  try {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64_000) {
      return NextResponse.json({ error: "That image is too large. Use one under 8 MB." }, { status: 413 });
    }
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Choose an image" }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: "That image is too large. Use one under 8 MB." }, { status: 413 });

    let data: Buffer;
    try {
      data = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000, animated: false })
        .rotate() // respect the phone's orientation before the metadata goes
        .resize(SIZE, SIZE, { fit: "cover", position: "attention" })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      return NextResponse.json({ error: "That file isn't an image we can read. Try a JPEG, PNG or WebP." }, { status: 400 });
    }

    const updated = await prisma.avatarImage.upsert({
      where: { userId: viewer.id },
      create: { userId: viewer.id, data, mimeType: "image/webp" },
      update: { data, mimeType: "image/webp" },
      select: { updatedAt: true },
    });
    // Versioned, so browsers and caches can keep each image forever.
    const image = `/api/avatars/${viewer.id}?v=${updated.updatedAt.getTime()}`;
    await prisma.user.update({ where: { id: viewer.id }, data: { image } });
    return NextResponse.json({ image });
  } catch (err) {
    return errorResponse(err, "Avatar upload");
  }
}

/** Removes the uploaded photo; avatars fall back to the person's initial. */
export async function DELETE() {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    await prisma.$transaction([
      prisma.avatarImage.deleteMany({ where: { userId: viewer.id } }),
      prisma.user.update({ where: { id: viewer.id }, data: { image: null } }),
    ]);
    return NextResponse.json({ image: null });
  } catch (err) {
    return errorResponse(err, "Avatar removal");
  }
}
