"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, Heart, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { profilePath } from "@/lib/social/usernames";
import { UserAvatar } from "./user-avatar";

interface Liker {
  name: string | null;
  username: string | null;
  image: string | null;
}

/**
 * "See who liked it" (or, for a list's owner, "Saved by 3 people"): opens who
 * they are. Loaded on first open.
 */
export function LikersButton({ endpoint, count, kind = "like" }: { endpoint: string; count: number; kind?: "like" | "save" }) {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Liker[] | null>(null);

  async function show() {
    setOpen(true);
    if (people) return;
    const res = await fetch(endpoint).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { users?: Liker[] } | null;
    setPeople(data?.users ?? []);
  }

  if (count === 0) return null;
  return (
    <>
      <button type="button" onClick={show} className="text-sm text-muted-foreground underline-offset-4 hover:text-white hover:underline">
        {kind === "save" ? `Saved by ${count} ${count === 1 ? "person" : "people"}` : "See who liked it"}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {kind === "save" ? (
                <>
                  <Bookmark className="h-5 w-5 fill-primary text-primary" /> Saved by
                </>
              ) : (
                <>
                  <Heart className="h-5 w-5 fill-rose-400 text-rose-400" /> Liked by
                </>
              )}
            </DialogTitle>
          </DialogHeader>
          {people === null ? (
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
          ) : people.length === 0 ? (
            <p className="text-sm text-muted-foreground">No one you can see.</p>
          ) : (
            <ul className="stagger space-y-1">
              {people.map((p) => (
                <li key={p.username}>
                  <Link href={profilePath(p.username!)} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg p-2 hover:bg-white/5">
                    <UserAvatar user={p} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{p.name || `@${p.username}`}</span>
                      <span className="block truncate text-xs text-muted-foreground">@{p.username}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
