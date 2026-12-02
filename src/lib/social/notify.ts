import { prisma } from "@/lib/db/client";
import { disabledTypes, type NotificationType } from "@/lib/notifications";
import { isBlockedBetween } from "./viewer";

interface SocialNotification {
  /** Who receives it. */
  userId: string;
  /** Who caused it. */
  actorId: string;
  type: Extract<NotificationType, "FOLLOW" | "LIKE" | "COMMENT" | "LIST_INVITE" | "MENTION" | "CLUB">;
  title: string;
  body: string;
  linkUrl: string;
  /**
   * "once": never again for the same person and target (unlike then like
   * again doesn't notify twice). "always": every time (each comment).
   */
  repeat: "once" | "always";
}

/**
 * Tells someone about another person's action on their things. Never about
 * their own actions, never between people who've blocked each other, and not
 * if they've switched that kind off. Failures are logged, not thrown.
 */
export async function notifySocial(n: SocialNotification): Promise<void> {
  try {
    if (n.userId === n.actorId) return;
    if ((await disabledTypes(n.userId)).has(n.type)) return;
    if (await isBlockedBetween(n.userId, n.actorId)) return;
    if (n.repeat === "once") {
      const sent = await prisma.notification.findFirst({
        where: { userId: n.userId, actorId: n.actorId, type: n.type, linkUrl: n.linkUrl },
        select: { id: true },
      });
      if (sent) return;
    }
    await prisma.notification.create({
      data: { userId: n.userId, actorId: n.actorId, type: n.type, title: n.title, body: n.body, linkUrl: n.linkUrl },
    });
  } catch (err) {
    console.error(`Social notification (${n.type}) failed`, err);
  }
}

/** "@name" for notification text. */
export function handle(user: { username: string | null; name?: string | null }) {
  return user.username ? `@${user.username}` : (user.name ?? "Someone");
}
