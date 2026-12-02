import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import { listForAction } from "@/lib/social/list-route";
import { positionAfter } from "@/lib/social/lists";
import { requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string; itemId: string }> };

const updateSchema = z
  .object({
    /** Move to just after this item; null moves to the top. */
    afterItemId: z.string().max(40).nullable().optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .refine((b) => b.afterItemId !== undefined || b.note !== undefined, "Nothing to change");

async function itemFor(ctx: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return { error };
  const { id, itemId } = await ctx.params;
  const { found, error: denied } = await listForAction(id, viewer, "edit");
  if (denied) return { error: denied };
  const item = await prisma.listItem.findFirst({ where: { id: itemId, listId: found.list.id }, select: { id: true } });
  if (!item) return { error: NextResponse.json({ error: "Item not found" }, { status: 404 }) };
  return { listId: found.list.id, itemId: item.id };
}

/** Moves an item, or changes its note. Owner and collaborators. */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    const target = await itemFor(ctx);
    if (target.error) return target.error;

    const parsed = updateSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid change" }, { status: 400 });
    const { afterItemId, note } = parsed.data;

    let position: number | undefined;
    if (afterItemId !== undefined) {
      if (afterItemId === target.itemId) return NextResponse.json({ error: "Can't move an item after itself" }, { status: 400 });
      try {
        position = await positionAfter(target.listId, afterItemId, target.itemId);
      } catch {
        return NextResponse.json({ error: "That item isn't on this list" }, { status: 400 });
      }
    }

    const item = await prisma.listItem.update({
      where: { id: target.itemId },
      data: { position, note: note === undefined ? undefined : note || null },
      select: { id: true, position: true, note: true },
    });
    await prisma.list.update({ where: { id: target.listId }, data: { updatedAt: new Date() } });
    return NextResponse.json(item);
  } catch (err) {
    return errorResponse(err, "Update list item");
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  try {
    const target = await itemFor(ctx);
    if (target.error) return target.error;
    await prisma.listItem.delete({ where: { id: target.itemId } });
    await prisma.list.update({ where: { id: target.listId }, data: { updatedAt: new Date() } });
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Remove list item");
  }
}
