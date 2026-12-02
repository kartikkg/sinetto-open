import Link from "next/link";
import Image from "next/image";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { formatDate } from "@/lib/utils";
import { getViewerTimeZone } from "@/lib/viewer-time-zone";
import { getImageUrl } from "@/lib/tmdb-images";
import { disabledTypes, NOTIFICATION_TYPES, syncNotifications } from "@/lib/notifications";
import { UserAvatar } from "@/components/social/user-avatar";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const session = await auth();
  // A user id, not just a session object (see statistics/page.tsx).
  const userId = session?.user?.id;
  if (!userId) redirect("/auth/signin?callbackUrl=/notifications");

  // Usually already done by the bell's check. This catches a first visit,
  // without holding the page up for long if TMDB is slow.
  await Promise.race([syncNotifications(userId), new Promise((resolve) => setTimeout(resolve, 2500))]);

  const [notifications, timeZone, off] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    getViewerTimeZone(),
    disabledTypes(userId),
  ]);

  // Social notifications name whoever caused them; look those people up in
  // one go so each row can show their face.
  const actorIds = [...new Set(notifications.map((n) => n.actorId).filter((id): id is string => !!id))];
  const actors = new Map(
    actorIds.length
      ? (await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, username: true, image: true } })).map((u) => [u.id, u])
      : []
  );

  // Shown as new this time, then counted as read.
  const unread = notifications.filter((n) => !n.read).map((n) => n.id);
  if (unread.length > 0) {
    after(() => prisma.notification.updateMany({ where: { id: { in: unread }, userId }, data: { read: true } }));
  }

  const allOff = Object.keys(NOTIFICATION_TYPES).every((t) => off.has(t as keyof typeof NOTIFICATION_TYPES));

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center gap-3 mb-8">
        <Bell className="h-7 w-7 text-primary" />
        <h1 className="text-3xl font-bold">Notifications</h1>
        <Link href="/settings#notifications" className="ml-auto text-sm text-muted-foreground hover:text-white">
          Settings
        </Link>
      </div>

      {notifications.length === 0 ? (
        <div className="text-center py-20">
          <Bell className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold">No notifications yet</h2>
          <p className="text-muted-foreground mt-2">
            {allOff
              ? "Notifications are switched off in Settings."
              : "You'll hear here when a series you're watching gets a new episode, or a film on your list comes out."}
          </p>
        </div>
      ) : (
        <ul className="stagger space-y-2">
          {notifications.map((n) => {
            const content = (
              <>
                {/* Social notifications carry the person who caused them;
                    the rest carry a poster. */}
                {n.actorId && actors.has(n.actorId) ? (
                  <UserAvatar user={actors.get(n.actorId)!} size="md" className="mt-0.5" />
                ) : (
                  n.imageUrl && (
                    <Image
                      src={getImageUrl(n.imageUrl, "w185")}
                      alt=""
                      width={40}
                      height={60}
                      className="h-[60px] w-10 shrink-0 rounded object-cover"
                    />
                  )
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm">{n.title}</p>
                  <p className="text-sm text-muted-foreground mt-0.5">{n.body}</p>
                  <p className="text-xs text-muted-foreground mt-2">{formatDate(n.createdAt.toISOString(), timeZone)}</p>
                </div>
                {!n.read && <span aria-label="New" className="soft-pulse mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
              </>
            );
            const className = `flex gap-3 p-4 rounded-xl border transition-colors ${
              n.read ? "border-border bg-card" : "border-primary/30 bg-primary/5"
            }`;
            return (
              <li key={n.id}>
                {n.linkUrl ? (
                  <Link href={n.linkUrl} className={`${className} hover:border-white/30`}>
                    {content}
                  </Link>
                ) : (
                  <div className={className}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
