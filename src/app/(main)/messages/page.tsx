import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { inbox } from "@/lib/social/messages";
import { timeAgo } from "@/lib/social/format";
import { getViewer } from "@/lib/social/viewer";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/social/cards";
import { UserAvatar } from "@/components/social/user-avatar";
import { NewMessageButton } from "@/components/messages/message-dialogs";
import { Button } from "@/components/ui/button";
import { SlidingTabs } from "@/components/motion/sliding-tabs";

export const metadata = { title: "Messages", robots: { index: false } };

interface Props {
  searchParams: Promise<{ tab?: string }>;
}

export default async function MessagesPage({ searchParams }: Props) {
  const viewer = await getViewer();
  if (!viewer) redirect("/auth/signin?callbackUrl=/messages");
  const tab = (await searchParams).tab === "requests" ? "requests" : "inbox";

  if (!viewer.username) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <EmptyState icon={MessageCircle} title="Join the community to send messages" body="Choose a username first. Messages are private between you and the other person.">
          <Button asChild>
            <Link href="/join?next=/messages">Choose a username</Link>
          </Button>
        </EmptyState>
      </div>
    );
  }

  const [conversations, requests] = await Promise.all([inbox(viewer, tab), tab === "inbox" ? inbox(viewer, "requests") : null]);
  const requestCount = tab === "requests" ? conversations.length : requests!.length;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-center gap-3">
        <MessageCircle className="h-7 w-7 text-primary" />
        <h1 className="text-3xl font-bold">Messages</h1>
        <div className="ml-auto">{!viewer.suspended && <NewMessageButton />}</div>
      </div>

      <SlidingTabs
        id="messages"
        label="Message folders"
        className="mb-4"
        active={tab}
        items={[
          { key: "inbox", href: "/messages", label: "Inbox" },
          {
            key: "requests",
            href: "/messages?tab=requests",
            label: "Requests",
            badge: requestCount > 0 ? <span className="rounded-full bg-black/20 px-1.5 text-xs">{requestCount}</span> : null,
          },
        ]}
      />

      {conversations.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title={tab === "inbox" ? "No messages yet" : "No message requests"}
          body={tab === "inbox" ? "Start a conversation, or send a film or list to someone from its page." : "Messages from people you don't follow wait here until you accept them."}
        />
      ) : (
        <ul className="stagger divide-y divide-white/5">
          {conversations.map((c) => (
            <li key={c.id}>
              <Link href={`/messages/${c.id}`} className="flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-white/5">
                <UserAvatar user={c.other ?? { name: "Deleted account", username: null }} size="md" />
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate text-sm", c.unread ? "font-bold text-white" : "font-medium")}>
                    {c.other ? c.other.name || `@${c.other.username}` : "Deleted account"}
                    {c.other?.username && <span className="ml-1.5 font-normal text-muted-foreground">@{c.other.username}</span>}
                  </p>
                  <p className={cn("truncate text-sm", c.unread ? "text-white" : "text-muted-foreground")}>
                    {c.last.mine && "You: "}
                    {c.last.text}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-xs text-muted-foreground">{timeAgo(c.last.at)}</span>
                  {c.unread && <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-label="Unread" />}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
