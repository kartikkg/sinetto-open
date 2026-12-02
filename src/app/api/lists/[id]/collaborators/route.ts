import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, isUniqueViolation, readJson } from "@/lib/api/http";
import { overLimit } from "@/lib/social/limits";
import { listForAction } from "@/lib/social/list-route";
import { MAX_COLLABORATORS } from "@/lib/social/lists";
import { handle, notifySocial } from "@/lib/social/notify";
import { findTargetUser } from "@/lib/social/targets";
import { requireMember } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({ username: z.string().trim().min(1).max(40) });

/**
 * Invites someone to edit a list. They see it (even if private) and can
 * accept or decline; once accepted they can add, remove and reorder titles.
 * Owner only.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "invite");
  if (limited) return limited;

  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "own");
    if (denied) return denied;
    const { list } = found;

    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Enter a username" }, { status: 400 });

    const target = await findTargetUser(viewer, parsed.data.username.replace(/^@/, ""));
    if (target.error) return target.error;
    if (target.blockedByViewer) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (target.user.id === viewer.id) return NextResponse.json({ error: "It's already your list" }, { status: 400 });

    if (list.collaborators.length >= MAX_COLLABORATORS) {
      return NextResponse.json({ error: `A list can have up to ${MAX_COLLABORATORS} collaborators` }, { status: 409 });
    }

    const created = await prisma.listCollaborator
      .create({ data: { listId: list.id, userId: target.user.id } })
      .then(() => true)
      .catch((err) => {
        if (isUniqueViolation(err)) return false;
        throw err;
      });
    if (!created) return NextResponse.json({ error: "They're already invited" }, { status: 409 });

    await notifySocial({
      userId: target.user.id,
      actorId: viewer.id,
      type: "LIST_INVITE",
      title: `${handle(viewer)} invited you to edit a list`,
      body: list.title,
      linkUrl: `/lists/${list.id}`,
      repeat: "always",
    });
    return NextResponse.json({ username: target.user.username, status: "INVITED" }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Invite collaborator");
  }
}
