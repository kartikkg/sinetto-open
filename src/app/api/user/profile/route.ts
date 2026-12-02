import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, isUniqueViolation, readJson } from "@/lib/api/http";
import { bioSchema, usernameSchema } from "@/lib/social/usernames";
import { overLimit } from "@/lib/social/limits";
import { requireUser } from "@/lib/social/viewer";

const bodySchema = z
  .object({
    username: usernameSchema.optional(),
    bio: bioSchema.optional(),
    activityPublic: z.boolean().optional(),
    watchlistPublic: z.boolean().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, "Nothing to change");

/**
 * The signed-in user's community profile. Choosing a username is how someone
 * joins: until then nothing about them is public. A username can be changed
 * but not removed.
 */
export async function PATCH(req: NextRequest) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  const limited = overLimit(viewer.id, "profile");
  if (limited) return limited;

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid profile" }, { status: 400 });
    }
    const { username, bio, activityPublic, watchlistPublic } = parsed.data;

    const user = await prisma.user.update({
      where: { id: viewer.id },
      data: { username, bio: bio === undefined ? undefined : bio || null, activityPublic, watchlistPublic },
      select: { username: true, bio: true, activityPublic: true, watchlistPublic: true },
    });
    return NextResponse.json(user);
  } catch (err) {
    if (isUniqueViolation(err)) return NextResponse.json({ error: "That username is taken" }, { status: 409 });
    return errorResponse(err, "Profile update");
  }
}
