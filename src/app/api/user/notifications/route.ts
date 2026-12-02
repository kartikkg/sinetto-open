import { after, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { syncNotifications } from "@/lib/notifications";
import { getViewer } from "@/lib/social/viewer";
import { unreadConversationCount } from "@/lib/social/messages";

/**
 * The signed-in user's unread notification count, for the bell. Also where
 * new notifications get created: the check runs after the response (at most
 * every half hour per user), so the count catches up on the next page load.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ unread: 0 });
  const userId = session.user.id;

  const [unread, viewer, unreadMessages] = await Promise.all([
    prisma.notification.count({ where: { userId, read: false } }),
    getViewer(),
    unreadConversationCount(userId),
  ]);
  after(() => syncNotifications(userId));
  // isAdmin only decides whether the menu shows a link to moderation; the page and its API check for themselves.
  return NextResponse.json({ unread, unreadMessages, isAdmin: !!viewer?.isAdmin }, { headers: { "Cache-Control": "private, no-store" } });
}
