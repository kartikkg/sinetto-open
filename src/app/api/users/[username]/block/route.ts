import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse } from "@/lib/api/http";
import { findTargetUser } from "@/lib/social/targets";
import { requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ username: string }> };

/**
 * Block someone: they disappear for each other (profiles, lists, reviews,
 * comments, feeds), follows between them end, and neither can follow,
 * comment on, like or invite the other. Collaboration on each other's lists
 * ends too. Silent: the blocked person isn't told.
 */
export async function POST(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    const target = await findTargetUser(viewer, (await params).username);
    if (target.error) return target.error;
    const { user } = target;
    if (user.id === viewer.id) return NextResponse.json({ error: "You can't block yourself" }, { status: 400 });

    const pair = (a: string, b: string) => ({ OR: [{ followerId: a, followingId: b }, { followerId: b, followingId: a }] });
    await prisma.$transaction([
      prisma.block.upsert({
        where: { blockerId_blockedId: { blockerId: viewer.id, blockedId: user.id } },
        create: { blockerId: viewer.id, blockedId: user.id },
        update: {},
      }),
      prisma.follow.deleteMany({ where: pair(viewer.id, user.id) }),
      prisma.activity.deleteMany({
        where: { type: "FOLLOWED", OR: [{ actorId: viewer.id, targetUserId: user.id }, { actorId: user.id, targetUserId: viewer.id }] },
      }),
      prisma.listCollaborator.deleteMany({
        where: { OR: [{ userId: user.id, list: { ownerId: viewer.id } }, { userId: viewer.id, list: { ownerId: user.id } }] },
      }),
    ]);
    return NextResponse.json({ blocked: true });
  } catch (err) {
    return errorResponse(err, "Block");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    const target = await findTargetUser(viewer, (await params).username);
    if (target.error) return target.error;
    await prisma.block.deleteMany({ where: { blockerId: viewer.id, blockedId: target.user.id } });
    return NextResponse.json({ blocked: false });
  } catch (err) {
    return errorResponse(err, "Unblock");
  }
}
