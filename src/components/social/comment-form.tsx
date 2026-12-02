"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSocialAction } from "@/lib/social/client";

type Parent = { listId: string } | { reviewId: string };

export function CommentForm({ parent, parentId, onDone, placeholder = "Add a comment…", autoFocus }: { parent: Parent; parentId?: string; onDone?: () => void; placeholder?: string; autoFocus?: boolean }) {
  const act = useSocialAction();
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const id = parentId ? `reply-${parentId}` : "comment";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    const result = await act("/api/comments", "POST", { ...parent, parentId, body });
    setBusy(false);
    if (!result.ok) return;
    setBody("");
    onDone?.();
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor={id} className="sr-only">
        {parentId ? "Write a reply" : "Add a comment"}
      </label>
      <textarea
        id={id}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={1000}
        rows={parentId ? 2 : 3}
        autoFocus={autoFocus}
        placeholder={placeholder}
        className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm placeholder:text-muted-foreground"
      />
      <div className="flex items-center justify-end gap-2">
        <span className="mr-auto text-xs text-muted-foreground">{body.length > 800 ? `${1000 - body.length} left` : ""}</span>
        {onDone && (
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={busy || !body.trim()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {parentId ? "Reply" : "Post"}
        </Button>
      </div>
    </form>
  );
}

/** "Reply" under a comment thread, opening a small form in place. */
export function ReplyToggle({ parent, parentId, replyTo }: { parent: Parent; parentId: string; replyTo: string | null }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-medium text-muted-foreground hover:text-white">
        Reply
      </button>
    );
  }
  return <CommentForm parent={parent} parentId={parentId} onDone={() => setOpen(false)} placeholder={replyTo ? `Reply to @${replyTo}…` : "Write a reply…"} autoFocus />;
}
