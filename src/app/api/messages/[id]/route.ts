import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import { overLimit } from "@/lib/social/limits";
import { attachmentSchema, loadConversation, messageBodySchema, recentMessages, sendMessage, viewMessages } from "@/lib/social/messages";
import { getViewer, requireMember, requireUser } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => NextResponse.json({ error: "Conversation not found" }, { status: 404 });

/**
 * New messages since ?after=<ms> (the open thread polls this), and when the
 * other person last read the conversation, for "Seen".
 */
export async function GET(req: NextRequest, { params }: Ctx) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Sign in first" }, { status: 401 });

  try {
    const loaded = await loadConversation(viewer, (await params).id);
    if (!loaded) return notFound();
    const afterMs = Number(req.nextUrl.searchParams.get("after"));
    const messages = loaded.blocked ? [] : await recentMessages(loaded, { after: afterMs > 0 ? new Date(afterMs) : undefined, take: 100 });
    return NextResponse.json(
      { messages: await viewMessages(viewer, messages), otherReadAt: loaded.other?.lastReadAt.toISOString() ?? null },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    return errorResponse(err, "Read messages");
  }
}

const sendSchema = z.object({ body: messageBodySchema.default(""), attachment: attachmentSchema.optional() });

export async function POST(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireMember();
  if (error) return error;
  const limited = overLimit(viewer.id, "message");
  if (limited) return limited;

  try {
    const loaded = await loadConversation(viewer, (await params).id);
    if (!loaded) return notFound();
    const parsed = sendSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid message" }, { status: 400 });
    const message = await sendMessage(viewer, loaded, parsed.data.body, parsed.data.attachment);
    const [view] = await viewMessages(viewer, [message]);
    return NextResponse.json(view, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Send message");
  }
}

const actionSchema = z.object({ action: z.enum(["read", "accept", "delete"]) });

/**
 * read: marks everything up to now as read. accept: moves a request to the
 * inbox. delete: removes the conversation from the viewer's side (the other
 * person keeps theirs); a new message brings it back.
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  try {
    const loaded = await loadConversation(viewer, (await params).id);
    if (!loaded) return notFound();
    const parsed = actionSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid action" }, { status: 400 });

    const now = new Date();
    const data =
      parsed.data.action === "read" ? { lastReadAt: now } : parsed.data.action === "accept" ? { accepted: true, lastReadAt: now } : { clearedAt: now, lastReadAt: now };
    await prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId: loaded.conversation.id, userId: viewer.id } },
      data,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Update conversation");
  }
}
