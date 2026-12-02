import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import * as activity from "@/lib/social/activity";
import { overLimit } from "@/lib/social/limits";
import {
  listDescriptionSchema,
  listTitleSchema,
  MAX_LISTS_PER_USER,
  resolveTitle,
  titleRefSchema,
  visibilitySchema,
} from "@/lib/social/lists";
import { getViewer, requireUser } from "@/lib/social/viewer";

/**
 * The signed-in user's lists they can add to (their own, and ones they
 * collaborate on), newest activity first. With ?kind=&id= each says whether
 * that title is already on it: this backs the "Add to list" menu.
 */
export async function GET(req: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Sign in first" }, { status: 401 });

  const ref = titleRefSchema.safeParse({ kind: req.nextUrl.searchParams.get("kind"), id: req.nextUrl.searchParams.get("id") });
  const where = ref.success
    ? ref.data.kind === "movie"
      ? { movie: { externalId: ref.data.id, externalSource: "tmdb" } }
      : { show: { externalId: ref.data.id, externalSource: "tmdb" } }
    : null;

  const lists = await prisma.list.findMany({
    where: { OR: [{ ownerId: viewer.id }, { collaborators: { some: { userId: viewer.id, status: "ACCEPTED" } } }] },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      title: true,
      visibility: true,
      ownerId: true,
      _count: { select: { items: true } },
      ...(where ? { items: { where, select: { id: true }, take: 1 } } : {}),
    },
  });

  return NextResponse.json({
    lists: lists.map((l) => ({
      id: l.id,
      title: l.title,
      visibility: l.visibility,
      own: l.ownerId === viewer.id,
      count: l._count.items,
      contains: "items" in l ? (l.items as unknown[]).length > 0 : undefined,
    })),
  });
}

const createSchema = z.object({
  title: listTitleSchema,
  description: listDescriptionSchema.optional(),
  visibility: visibilitySchema.default("PUBLIC"),
  ranked: z.boolean().default(false),
  /** Optionally start the list with a title (from "Add to list → New list"). */
  firstTitle: titleRefSchema.optional(),
});

/** Creates a list. Without a username a list can only be private. */
export async function POST(req: NextRequest) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  const limited = overLimit(viewer.id, "list");
  if (limited) return limited;

  try {
    const parsed = createSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid list" }, { status: 400 });
    const { title, description, ranked, firstTitle } = parsed.data;
    const visibility = viewer.username ? parsed.data.visibility : "PRIVATE";

    if ((await prisma.list.count({ where: { ownerId: viewer.id } })) >= MAX_LISTS_PER_USER) {
      return NextResponse.json({ error: `You can have up to ${MAX_LISTS_PER_USER} lists` }, { status: 409 });
    }

    const titleIds = firstTitle ? await resolveTitle(firstTitle) : null;
    const list = await prisma.list.create({
      data: {
        ownerId: viewer.id,
        title,
        description: description || null,
        visibility,
        ranked,
        ...(titleIds ? { items: { create: { ...titleIds, position: 1024, addedById: viewer.id } } } : {}),
      },
      select: { id: true, title: true, visibility: true },
    });

    if (visibility === "PUBLIC") await activity.listCreated(viewer.id, list.id);
    return NextResponse.json(list, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Create list");
  }
}
