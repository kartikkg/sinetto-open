"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";

export function ReviewEditor({
  kind,
  id,
  title,
  existing,
  canPost,
}: {
  kind: "movie" | "tv";
  id: string;
  title: string;
  existing: { id: string; content: string; containsSpoilers: boolean } | null;
  /** Signed in with a username. */
  canPost: boolean;
}) {
  const act = useSocialAction();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState(existing?.content ?? "");
  const [spoilers, setSpoilers] = useState(existing?.containsSpoilers ?? false);
  const [busy, setBusy] = useState(false);

  if (!canPost) {
    return (
      <p className="text-sm text-muted-foreground">
        <Link href={`/join?next=${encodeURIComponent(kind === "movie" ? `/movies/${id}` : `/shows/${id}`)}`} className="text-white underline">
          Choose a username
        </Link>{" "}
        to write a review.
      </p>
    );
  }

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)} className="gap-2">
        <PenLine className="h-4 w-4" />
        {existing ? "Edit your review" : "Write a review"}
      </Button>
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const result = await act("/api/reviews", "PUT", { kind, id, content, containsSpoilers: spoilers });
    setBusy(false);
    if (!result.ok) return;
    toast({ title: existing ? "Review updated" : "Review posted", description: title });
    setOpen(false);
    router.refresh();
  }

  async function remove() {
    if (!existing || !window.confirm("Delete your review? Its likes and comments go too.")) return;
    setBusy(true);
    const result = await act(`/api/reviews/${existing.id}`, "DELETE");
    setBusy(false);
    if (!result.ok) return;
    setContent("");
    setOpen(false);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-xl border border-border bg-card p-4">
      <label htmlFor="review" className="text-sm font-medium">
        Your review of {title}
      </label>
      <textarea
        id="review"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        maxLength={5000}
        rows={6}
        autoFocus
        placeholder="What did you think? Rate it with the stars above."
        className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm leading-relaxed placeholder:text-muted-foreground"
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={spoilers} onChange={(e) => setSpoilers(e.target.checked)} className="h-4 w-4 accent-primary" />
        Contains spoilers (hidden until someone chooses to read it)
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy || !content.trim()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {existing ? "Save review" : "Post review"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
          Cancel
        </Button>
        {existing && (
          <Button type="button" variant="ghost" onClick={remove} disabled={busy} className="ml-auto text-muted-foreground hover:text-red-400">
            Delete
          </Button>
        )}
        <span className="text-xs text-muted-foreground">{content.length > 4500 ? `${5000 - content.length} left` : ""}</span>
      </div>
    </form>
  );
}
