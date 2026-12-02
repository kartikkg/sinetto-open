"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";
import { UserAvatar } from "./user-avatar";

export interface Collaborator {
  username: string;
  name: string | null;
  image: string | null;
  status: "INVITED" | "ACCEPTED";
}

/** Owner: invite and remove people. Everyone else who can edit sees who they're editing with. */
export function CollaboratorsButton({ listId, collaborators, isOwner }: { listId: string; collaborators: Collaborator[]; isOwner: boolean }) {
  const act = useSocialAction();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const result = await act(`/api/lists/${listId}/collaborators`, "POST", { username: username.trim() });
    setBusy(false);
    if (!result.ok) return;
    toast({ title: `Invited @${username.trim().replace(/^@/, "")}` });
    setUsername("");
    router.refresh();
  }

  async function remove(c: Collaborator) {
    if (!window.confirm(`Remove @${c.username} from this list?`)) return;
    const result = await act(`/api/lists/${listId}/collaborators/${encodeURIComponent(c.username)}`, "DELETE");
    if (result.ok) router.refresh();
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="gap-1.5">
        <Users className="h-4 w-4" />
        {isOwner ? "Collaborators" : "Editors"}
        {collaborators.length > 0 && <span className="tabular-nums text-muted-foreground">{collaborators.length}</span>}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit together</DialogTitle>
            <DialogDescription>
              Collaborators can add, remove and reorder titles, even on a private list. Only you can change its details or delete it.
            </DialogDescription>
          </DialogHeader>

          {isOwner && (
            <form onSubmit={invite} className="flex gap-2">
              <label htmlFor="invite" className="sr-only">
                Username to invite
              </label>
              <Input id="invite" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@username" autoCapitalize="none" autoComplete="off" />
              <Button type="submit" disabled={busy || !username.trim()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                Invite
              </Button>
            </form>
          )}

          {collaborators.length === 0 ? (
            <p className="text-sm text-muted-foreground">No collaborators yet.</p>
          ) : (
            <ul className="space-y-2">
              {collaborators.map((c) => (
                <li key={c.username} className="flex items-center gap-3">
                  <UserAvatar user={c} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.name || `@${c.username}`}</p>
                    <p className="text-xs text-muted-foreground">
                      @{c.username} · {c.status === "INVITED" ? "Invited" : "Editing"}
                    </p>
                  </div>
                  {isOwner && (
                    <Button variant="ghost" size="sm" onClick={() => remove(c)}>
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** For someone invited to edit a list: accept or decline. For a collaborator: leave. */
export function MembershipActions({ listId, username, status }: { listId: string; username: string; status: "INVITED" | "ACCEPTED" }) {
  const act = useSocialAction();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const path = `/api/lists/${listId}/collaborators/${encodeURIComponent(username)}`;

  async function run(method: "PATCH" | "DELETE", done: string) {
    setBusy(true);
    const result = await act(path, method);
    setBusy(false);
    if (!result.ok) return;
    toast({ title: done });
    router.refresh();
  }

  if (status === "ACCEPTED") {
    return (
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => window.confirm("Stop editing this list?") && run("DELETE", "You left the list")}>
        Leave list
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <p className="flex-1 text-sm">You&apos;ve been invited to edit this list.</p>
      <Button size="sm" disabled={busy} onClick={() => run("PATCH", "You can now edit this list")}>
        Accept
      </Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => run("DELETE", "Invitation declined")}>
        Decline
      </Button>
    </div>
  );
}
