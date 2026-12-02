import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import { overLimit } from "@/lib/social/limits";
import { attachmentSchema, loadConversation, messageBodySchema, openConversation, sendMessage } from "@/lib/social/messages";
import { requireMember } from "@/lib/social/viewer";

const bodySchema = z.object({
  username: z.string().trim().min(1).max(40),
  body: messageBodySchema.optional(),
  attachment: attachmentSchema.optional(),
});

/**
 * Opens (or finds) the member's conversation with someone, optionally sending
 * a first message with it: "Message" on a profile, and "Send" on a list or
 * title. Returns the conversation id.
 */
export async function POST(req: NextRequest) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "conversation");
  if (limited) return limited;

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid message" }, { status: 400 });
    const { body, attachment } = parsed.data;

    const target = await prisma.user.findUnique({
      where: { username: parsed.data.username.replace(/^@/, "").toLowerCase() },
      select: { id: true, username: true, suspendedAt: true },
    });
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const conversationId = await openConversation(viewer, target);
    if (body || attachment) {
      const messageLimited = overLimit(viewer.id, "message");
      if (messageLimited) return messageLimited;
      const loaded = await loadConversation(viewer, conversationId);
      await sendMessage(viewer, loaded!, body ?? "", attachment);
    }
    return NextResponse.json({ conversationId }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Start conversation");
  }
}
