import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import { listForAction } from "@/lib/social/list-route";
import { listDescriptionSchema, listTitleSchema, visibilitySchema } from "@/lib/social/lists";
import { requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

const updateSchema = z
  .object({
    title: listTitleSchema.optional(),
    description: listDescriptionSchema.optional(),
    visibility: visibilitySchema.optional(),
    ranked: z.boolean().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, "Nothing to change");

/** Edits a list's details. Owner only; collaborators edit the items. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "own");
    if (denied) return denied;

    const parsed = updateSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid list" }, { status: 400 });
    const { title, description, visibility, ranked } = parsed.data;
    if (visibility === "PUBLIC" && !viewer.username) {
      return NextResponse.json({ error: "Choose a username to make lists public", code: "NO_USERNAME" }, { status: 403 });
    }

    const list = await prisma.list.update({
      where: { id: found.list.id },
      data: { title, description: description === undefined ? undefined : description || null, visibility, ranked },
      select: { id: true, title: true, description: true, visibility: true, ranked: true },
    });
    return NextResponse.json(list);
  } catch (err) {
    return errorResponse(err, "Update list");
  }
}

/** Deletes a list with its items, likes, saves and comments. Owner only. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "own");
    if (denied) return denied;
    await prisma.list.delete({ where: { id: found.list.id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Delete list");
  }
}
