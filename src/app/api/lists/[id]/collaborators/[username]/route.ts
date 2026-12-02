import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse } from "@/lib/api/http";
import { listForAction } from "@/lib/social/list-route";
import { requireMember, requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string; username: string }> };

async function membership(listId: string, username: string) {
  const user = await prisma.user.findUnique({ where: { username: decodeURIComponent(username).toLowerCase() }, select: { id: true } });
  if (!user) return null;
  return prisma.listCollaborator.findUnique({ where: { listId_userId: { listId, userId: user.id } } });
}

/** Accepts an invitation. Only the invited person, for themselves. */
export async function PATCH(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;

  try {
    const { id, username } = await params;
    const { found, error: denied } = await listForAction(id, viewer, "view");
    if (denied) return denied;

    const row = await membership(found.list.id, username);
    if (!row || row.userId !== viewer.id) return NextResponse.json({ error: "Invitation not found" }, { status: 404 });
    await prisma.listCollaborator.update({
      where: { listId_userId: { listId: row.listId, userId: row.userId } },
      data: { status: "ACCEPTED" },
    });
    return NextResponse.json({ status: "ACCEPTED" });
  } catch (err) {
    return errorResponse(err, "Accept invitation");
  }
}

/** The owner removes a collaborator, or a collaborator leaves or declines. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    const { id, username } = await params;
    const { found, error: denied } = await listForAction(id, viewer, "view");
    if (denied) return denied;

    const row = await membership(found.list.id, username);
    if (!row) return NextResponse.json({ error: "Not a collaborator" }, { status: 404 });
    if (row.userId !== viewer.id && !found.access.own) {
      return NextResponse.json({ error: "Only the list's owner can remove collaborators" }, { status: 403 });
    }
    await prisma.listCollaborator.delete({ where: { listId_userId: { listId: row.listId, userId: row.userId } } });
    return NextResponse.json({ removed: true });
  } catch (err) {
    return errorResponse(err, "Remove collaborator");
  }
}
