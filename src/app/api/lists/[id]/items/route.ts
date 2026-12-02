import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, isUniqueViolation, readJson } from "@/lib/api/http";
import * as activity from "@/lib/social/activity";
import { overLimit } from "@/lib/social/limits";
import { listForAction } from "@/lib/social/list-route";
import { endPosition, MAX_LIST_ITEMS, resolveTitle, titleRefSchema } from "@/lib/social/lists";
import { requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

const addSchema = titleRefSchema.extend({ note: z.string().trim().max(500).optional() });

/** Adds a film or series to the end of a list. Owner and collaborators. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  const limited = overLimit(viewer.id, "listItem");
  if (limited) return limited;

  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "edit");
    if (denied) return denied;
    const { list } = found;

    const parsed = addSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid title" }, { status: 400 });

    if ((await prisma.listItem.count({ where: { listId: list.id } })) >= MAX_LIST_ITEMS) {
      return NextResponse.json({ error: `A list can hold up to ${MAX_LIST_ITEMS} titles` }, { status: 409 });
    }

    const titleIds = await resolveTitle(parsed.data);
    const item = await prisma.listItem
      .create({
        data: { listId: list.id, ...titleIds, position: await endPosition(list.id), note: parsed.data.note || null, addedById: viewer.id },
        select: { id: true, position: true },
      })
      .catch((err) => {
        if (isUniqueViolation(err)) return null;
        throw err;
      });
    if (!item) return NextResponse.json({ error: "That's already on this list" }, { status: 409 });

    await prisma.list.update({ where: { id: list.id }, data: { updatedAt: new Date() } });
    if (list.visibility === "PUBLIC" && viewer.username) await activity.addedToList(viewer.id, list.id, titleIds);
    return NextResponse.json(item, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Add to list");
  }
}

/** Removes a title from a list by TMDB id (?kind=movie&id=…), for the "Add to list" menu. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "edit");
    if (denied) return denied;

    const ref = titleRefSchema.safeParse({ kind: req.nextUrl.searchParams.get("kind"), id: req.nextUrl.searchParams.get("id") });
    if (!ref.success) return NextResponse.json({ error: "Invalid title" }, { status: 400 });
    const title = { externalId: ref.data.id, externalSource: "tmdb" };

    await prisma.listItem.deleteMany({
      where: { listId: found.list.id, ...(ref.data.kind === "movie" ? { movie: title } : { show: title }) },
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Remove from list");
  }
}
