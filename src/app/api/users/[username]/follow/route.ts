import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse, isUniqueViolation } from "@/lib/api/http";
import * as activity from "@/lib/social/activity";
import { overLimit } from "@/lib/social/limits";
import { handle, notifySocial } from "@/lib/social/notify";
import { findTargetUser } from "@/lib/social/targets";
import { profilePath } from "@/lib/social/usernames";
import { requireMember } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ username: string }> };

async function counts(userId: string) {
  const followers = await prisma.follow.count({ where: { followingId: userId } });
  return { followers };
}

/** Follow someone. Anyone can be followed, except across a block. */
export async function POST(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "follow");
  if (limited) return limited;

  try {
    const target = await findTargetUser(viewer, (await params).username);
    if (target.error) return target.error;
    const { user } = target;
    if (user.id === viewer.id) return NextResponse.json({ error: "You can't follow yourself" }, { status: 400 });
    if (target.blockedByViewer) return NextResponse.json({ error: "Unblock them first" }, { status: 409 });

    const created = await prisma.follow
      .create({ data: { followerId: viewer.id, followingId: user.id } })
      .then(() => true)
      .catch((err) => {
        if (isUniqueViolation(err)) return false; // already following
        throw err;
      });
    if (created) {
      await activity.toggled(viewer.id, "FOLLOWED", { targetUserId: user.id }, true);
      await notifySocial({
        userId: user.id,
        actorId: viewer.id,
        type: "FOLLOW",
        title: `${handle(viewer)} followed you`,
        body: "See what they're watching and follow them back.",
        linkUrl: profilePath(viewer.username!),
        repeat: "once",
      });
    }
    return NextResponse.json({ following: true, ...(await counts(user.id)) });
  } catch (err) {
    return errorResponse(err, "Follow");
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;

  try {
    const target = await findTargetUser(viewer, (await params).username);
    if (target.error) return target.error;
    await prisma.follow.deleteMany({ where: { followerId: viewer.id, followingId: target.user.id } });
    await activity.toggled(viewer.id, "FOLLOWED", { targetUserId: target.user.id }, false);
    return NextResponse.json({ following: false, ...(await counts(target.user.id)) });
  } catch (err) {
    return errorResponse(err, "Unfollow");
  }
}
