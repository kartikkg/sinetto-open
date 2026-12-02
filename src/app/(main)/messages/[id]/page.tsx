import Link from "next/link";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { loadConversation, recentMessages, REQUEST_MESSAGE_LIMIT, viewMessages } from "@/lib/social/messages";
import { getViewer } from "@/lib/social/viewer";
import { PersonLink } from "@/components/social/cards";
import { UserAvatar } from "@/components/social/user-avatar";
import { ConversationMenu, RequestBanner } from "@/components/messages/conversation-actions";
import { Thread } from "@/components/messages/thread";

export const metadata = { title: "Messages", robots: { index: false } };

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ConversationPage({ params }: Props) {
  const viewer = await getViewer();
  const { id } = await params;
  if (!viewer) redirect(`/auth/signin?callbackUrl=/messages/${id}`);
  const loaded = await loadConversation(viewer, id);
  if (!loaded) notFound();
  const { me, other, blocked, conversation } = loaded;

  const messages = blocked ? [] : await recentMessages(loaded, { take: 200 });
  const views = await viewMessages(viewer, messages);

  // Opening a request doesn't tell the sender it was seen; accepting or replying does.
  if (me.accepted) {
    after(() =>
      prisma.conversationMember.update({ where: { conversationId_userId: { conversationId: conversation.id, userId: viewer.id } }, data: { lastReadAt: new Date() } })
    );
  }

  const sentWhileRequest = other && !other.accepted ? messages.filter((m) => m.senderId === viewer.id).length : 0;
  const cannotSend = !other
    ? "This account no longer exists."
    : blocked
      ? "You can't message this person."
      : other.user.suspendedAt
        ? "This account is suspended."
        : viewer.suspended
          ? "Your account is suspended."
          : sentWhileRequest >= REQUEST_MESSAGE_LIMIT
            ? `Your message request is waiting for @${other.user.username} to accept it.`
            : null;

  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem-5rem)] max-w-2xl flex-col px-4 py-4 sm:px-6 lg:h-[calc(100dvh-4rem)]">
      <header className="flex items-center gap-3 border-b border-white/10 pb-3">
        <Link href={me.accepted ? "/messages" : "/messages?tab=requests"} aria-label="Back to messages" className="-m-2 p-2 text-muted-foreground hover:text-white">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <UserAvatar user={other?.user ?? { name: "Deleted account", username: null }} size="sm" />
        <div className="min-w-0 flex-1">
          {other ? <PersonLink user={other.user} className="block truncate" /> : <span className="font-semibold">Deleted account</span>}
          {other?.user.username && <p className="truncate text-xs text-muted-foreground">@{other.user.username}</p>}
        </div>
        <ConversationMenu conversationId={conversation.id} username={other?.user.username ?? null} userId={other?.userId ?? null} />
      </header>

      {!me.accepted && other?.user.username && !blocked && (
        <div className="pt-3">
          <RequestBanner conversationId={conversation.id} username={other.user.username} />
        </div>
      )}
      {other && !other.accepted && sentWhileRequest > 0 && sentWhileRequest < REQUEST_MESSAGE_LIMIT && (
        <p className="pt-3 text-center text-xs text-muted-foreground">
          This is a message request: @{other.user.username} will see it when they accept.
        </p>
      )}

      <Thread
        conversationId={conversation.id}
        initialMessages={views}
        initialOtherReadAt={other && other.accepted ? other.lastReadAt.toISOString() : null}
        canSend={!cannotSend}
        cannotSendReason={cannotSend ?? undefined}
      />
    </div>
  );
}
