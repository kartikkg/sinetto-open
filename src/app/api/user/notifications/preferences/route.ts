import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import { NOTIFICATION_TYPES, type NotificationType } from "@/lib/notifications";

const bodySchema = z.object({
  type: z.enum(Object.keys(NOTIFICATION_TYPES) as [NotificationType, ...NotificationType[]]),
  enabled: z.boolean(),
});

/** Turns one kind of notification on or off for the signed-in user. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid preference" }, { status: 400 });
    const { type, enabled } = parsed.data;

    await prisma.notificationPreference.upsert({
      where: { userId_type: { userId, type } },
      create: { userId, type, enabled },
      update: { enabled },
    });
    return NextResponse.json({ type, enabled });
  } catch (err) {
    return errorResponse(err, "Notification preference");
  }
}
