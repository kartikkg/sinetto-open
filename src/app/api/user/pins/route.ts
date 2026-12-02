import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { ensureMovie, ensureShow } from "@/lib/db/ensure-content";
import { errorResponse, readJson } from "@/lib/api/http";
import { requireUser } from "@/lib/social/viewer";

const MAX_PINS = 4;

const bodySchema = z.object({
  items: z
    .array(z.object({ kind: z.enum(["movie", "tv"]), id: z.string().regex(/^[1-9]\d{0,9}$/) }))
    .max(MAX_PINS, "Pin up to four"),
});

/** Replaces the favourites pinned to the top of the profile, in order. */
export async function PUT(req: NextRequest) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid pins" }, { status: 400 });
    const unique = [...new Map(parsed.data.items.map((i) => [`${i.kind}:${i.id}`, i])).values()];
    const titles = await Promise.all(unique.map(async (i) => (i.kind === "movie" ? { movieId: (await ensureMovie(i.id)).id } : { showId: (await ensureShow(i.id)).id })));
    await prisma.$transaction([
      prisma.profilePin.deleteMany({ where: { userId: viewer.id } }),
      ...titles.map((t, position) => prisma.profilePin.create({ data: { userId: viewer.id, position, ...t } })),
    ]);
    return NextResponse.json({ pinned: titles.length });
  } catch (err) {
    return errorResponse(err, "Pin favourites");
  }
}
