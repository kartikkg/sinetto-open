"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";
import { ReportDialog } from "@/components/social/report-dialog";

/** Accept, delete or block, for a message request. */
export function RequestBanner({ conversationId, username }: { conversationId: string; username: string }) {
  const act = useSocialAction();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<boolean>, done?: string, goToInbox?: boolean) {
    setBusy(true);
    const ok = await fn();
    setBusy(false);
    if (!ok) return;
    if (done) toast({ title: done });
    if (goToInbox) router.push("/messages?tab=requests");
    router.refresh();
  }

  const patch = (action: string) => async () => (await act(`/api/messages/${conversationId}`, "PATCH", { action })).ok;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <p className="w-full text-sm sm:w-auto sm:flex-1">
        <strong>@{username}</strong> wants to message you. They won&apos;t know you&apos;ve seen it unless you accept or reply.
      </p>
      <Button size="sm" disabled={busy} onClick={() => run(patch("accept"), "Request accepted")}>
        Accept
      </Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => run(patch("delete"), "Request deleted", true)}>
        Delete
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        className="text-red-400"
        onClick={() =>
          window.confirm(`Block @${username}? They won't be able to message you or see your profile.`) &&
          run(async () => (await act(`/api/users/${encodeURIComponent(username)}/block`, "POST")).ok && (await patch("delete")()), `Blocked @${username}`, true)
        }
      >
        Block
      </Button>
    </div>
  );
}

/** "⋯" in a conversation: delete it for yourself, report or block the other person. */
export function ConversationMenu({ conversationId, username, userId }: { conversationId: string; username: string | null; userId: string | null }) {
  const act = useSocialAction();
  const router = useRouter();
  const [reporting, setReporting] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Conversation options">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            onSelect={async () => {
              if (!window.confirm("Delete this conversation? It's removed for you only.")) return;
              if ((await act(`/api/messages/${conversationId}`, "PATCH", { action: "delete" })).ok) {
                router.push("/messages");
                router.refresh();
              }
            }}
          >
            Delete conversation
          </DropdownMenuItem>
          {userId && <DropdownMenuItem onSelect={() => setReporting(true)}>Report @{username}</DropdownMenuItem>}
          {username && (
            <DropdownMenuItem
              className="text-red-400"
              onSelect={async () => {
                if (!window.confirm(`Block @${username}? Neither of you will be able to message or see the other.`)) return;
                if ((await act(`/api/users/${encodeURIComponent(username)}/block`, "POST")).ok) {
                  toast({ title: `Blocked @${username}` });
                  router.push("/messages");
                  router.refresh();
                }
              }}
            >
              Block @{username}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {userId && <ReportDialog open={reporting} onOpenChange={setReporting} target="USER" targetId={userId} />}
    </>
  );
}
