import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse, isUniqueViolation } from "@/lib/api/http";
import { overLimit } from "@/lib/social/limits";
import { listForAction } from "@/lib/social/list-route";
import { likersOf } from "@/lib/social/likers";
import { handle, notifySocial } from "@/lib/social/notify";
import { requireMember } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

const saves = (listId: string) => prisma.listSave.count({ where: { listId } });

/** Who saved the list. Only its owner sees this; they're told of each save anyway. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "view");
    if (denied) return denied;
    if (found.list.ownerId !== viewer.id) return NextResponse.json({ error: "Only the list's owner can see who saved it" }, { status: 403 });
    return NextResponse.json({ users: await likersOf({ savedListId: found.list.id }, viewer) });
  } catch (err) {
    return errorResponse(err, "List savers");
  }
}

/** Follows someone else's list: it appears under Lists → Saved and its updates in the feed. */
export async function POST(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "like");
  if (limited) return limited;

  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "view");
    if (denied) return denied;
    const { list } = found;
    if (list.ownerId === viewer.id) return NextResponse.json({ error: "It's already your list" }, { status: 400 });

    const created = await prisma.listSave
      .create({ data: { userId: viewer.id, listId: list.id } })
      .then(() => true)
      .catch((err) => {
        if (isUniqueViolation(err)) return false;
        throw err;
      });
    if (created) {
      await notifySocial({
        userId: list.ownerId,
        actorId: viewer.id,
        type: "LIKE",
        title: `${handle(viewer)} saved your list`,
        body: list.title,
        linkUrl: `/lists/${list.id}?saved`,
        repeat: "once",
      });
    }
    return NextResponse.json({ saved: true, saves: await saves(list.id) });
  } catch (err) {
    return errorResponse(err, "Save list");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;

  try {
    // No view check: someone can always drop a list they saved, even if it has since gone private.
    const listId = (await params).id;
    await prisma.listSave.deleteMany({ where: { userId: viewer.id, listId } });
    return NextResponse.json({ saved: false, saves: await saves(listId) });
  } catch (err) {
    return errorResponse(err, "Unsave list");
  }
}
