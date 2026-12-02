"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Loader2, PenSquare, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast, ToastAction } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";
import { UserAvatar } from "@/components/social/user-avatar";
import { PeoplePicker, type PickedPerson } from "./people-picker";

/** "New message" in the inbox: pick someone, then go to your conversation. */
export function NewMessageButton() {
  const act = useSocialAction();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function start(person: PickedPerson) {
    setBusy(true);
    const result = await act<{ conversationId: string }>("/api/messages", "POST", { username: person.username });
    setBusy(false);
    if (!result.ok || !result.data) return;
    setOpen(false);
    router.push(`/messages/${result.data.conversationId}`);
  }

  return (
    <>
      <Button onClick={() => setOpen(true)} className="gap-2">
        <PenSquare className="h-4 w-4" /> New message
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New message</DialogTitle>
            <DialogDescription>People who don&apos;t follow you will get it as a message request.</DialogDescription>
          </DialogHeader>
          {busy ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Opening conversation…
            </p>
          ) : (
            <PeoplePicker onPick={start} autoFocus />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** "Message" on someone's profile. */
export function MessageUserButton({ username }: { username: string }) {
  const act = useSocialAction();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const result = await act<{ conversationId: string }>("/api/messages", "POST", { username });
        setBusy(false);
        if (result.ok && result.data) router.push(`/messages/${result.data.conversationId}`);
      }}
      className="gap-1.5"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      Message
    </Button>
  );
}

/**
 * "Send" on a film, series or list: share it with someone in a message,
 * optionally with a note.
 */
export function SendToButton({ attachment, label, variant = "outline", compact }: { attachment: string; label: string; variant?: "outline" | "ghost"; compact?: boolean }) {
  const { status } = useSession();
  const act = useSocialAction();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [person, setPerson] = useState<PickedPerson | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!person) return;
    setBusy(true);
    const result = await act<{ conversationId: string }>("/api/messages", "POST", { username: person.username, body: note.trim() || undefined, attachment });
    setBusy(false);
    if (!result.ok || !result.data) return;
    const conversationId = result.data.conversationId;
    setOpen(false);
    setPerson(null);
    setNote("");
    toast({
      title: `Sent to @${person.username}`,
      description: label,
      action: (
        <ToastAction altText="Open conversation" onClick={() => router.push(`/messages/${conversationId}`)}>
          Open
        </ToastAction>
      ),
    });
  }

  return (
    <>
      <Button
        variant={variant}
        size={compact ? "icon" : "sm"}
        className={compact ? "h-11 w-11" : "gap-1.5"}
        aria-label={compact ? `Send ${label} to someone` : undefined}
        onClick={() => (status === "authenticated" ? setOpen(true) : router.push("/auth/signin"))}
      >
        <Send className="h-4 w-4" />
        {!compact && "Send"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={send} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Send in a message</DialogTitle>
              <DialogDescription>{label}</DialogDescription>
            </DialogHeader>
            {person ? (
              <div className="flex items-center gap-3 rounded-lg border border-border p-2">
                <UserAvatar user={person} size="sm" />
                <span className="flex-1 text-sm">
                  {person.name || `@${person.username}`} <span className="text-muted-foreground">@{person.username}</span>
                </span>
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => setPerson(null)} aria-label="Choose someone else">
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <PeoplePicker onPick={setPerson} autoFocus />
            )}
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
              rows={2}
              placeholder="Add a note (optional)"
              className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm placeholder:text-muted-foreground"
            />
            <DialogFooter>
              <Button type="submit" disabled={!person || busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
