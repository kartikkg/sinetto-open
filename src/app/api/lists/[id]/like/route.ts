import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse, isUniqueViolation } from "@/lib/api/http";
import * as activity from "@/lib/social/activity";
import { overLimit } from "@/lib/social/limits";
import { listForAction } from "@/lib/social/list-route";
import { handle, notifySocial } from "@/lib/social/notify";
import { getViewer, requireMember } from "@/lib/social/viewer";
import { likersOf } from "@/lib/social/likers";

type Ctx = { params: Promise<{ id: string }> };

const likes = (listId: string) => prisma.listLike.count({ where: { listId } });

/** Who liked the list, for anyone who can see it. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const viewer = await getViewer();
    const { found, error: denied } = await listForAction((await params).id, viewer, "view");
    if (denied) return denied;
    return NextResponse.json({ users: await likersOf({ listId: found.list.id }, viewer) });
  } catch (err) {
    return errorResponse(err, "List likes");
  }
}

export async function POST(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "like");
  if (limited) return limited;

  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "view");
    if (denied) return denied;
    const { list } = found;
    if (list.ownerId === viewer.id) return NextResponse.json({ error: "You can't like your own list" }, { status: 400 });

    const created = await prisma.listLike
      .create({ data: { userId: viewer.id, listId: list.id } })
      .then(() => true)
      .catch((err) => {
        if (isUniqueViolation(err)) return false;
        throw err;
      });
    if (created) {
      if (list.visibility === "PUBLIC") await activity.toggled(viewer.id, "LIKED_LIST", { listId: list.id }, true);
      await notifySocial({
        userId: list.ownerId,
        actorId: viewer.id,
        type: "LIKE",
        title: `${handle(viewer)} liked your list`,
        body: list.title,
        linkUrl: `/lists/${list.id}`,
        repeat: "once",
      });
    }
    return NextResponse.json({ liked: true, likes: await likes(list.id) });
  } catch (err) {
    return errorResponse(err, "Like list");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;

  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "view");
    if (denied) return denied;
    await prisma.listLike.deleteMany({ where: { userId: viewer.id, listId: found.list.id } });
    await activity.toggled(viewer.id, "LIKED_LIST", { listId: found.list.id }, false);
    return NextResponse.json({ liked: false, likes: await likes(found.list.id) });
  } catch (err) {
    return errorResponse(err, "Unlike list");
  }
}
