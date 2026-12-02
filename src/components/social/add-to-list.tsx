"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Check, ListPlus, Loader2, Lock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";

interface MenuList {
  id: string;
  title: string;
  visibility: string;
  count: number;
  contains?: boolean;
}

/**
 * "Add to list" on a film or series: every list the person can edit, with a
 * tick on the ones that already have it (tap to remove), and a quick way to
 * start a new list with it.
 */
export function AddToListButton({ kind, id, title }: { kind: "movie" | "tv"; id: string; title: string }) {
  const { status } = useSession();
  const act = useSocialAction();
  const [lists, setLists] = useState<MenuList[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");

  async function load() {
    if (status !== "authenticated") return;
    try {
      const res = await fetch(`/api/lists?kind=${kind}&id=${id}`);
      const data = (await res.json()) as { lists?: MenuList[] };
      setLists(data.lists ?? []);
    } catch {
      setLists([]);
    }
  }

  async function toggle(list: MenuList) {
    setBusy(list.id);
    const result = list.contains
      ? await act(`/api/lists/${list.id}/items?kind=${kind}&id=${id}`, "DELETE")
      : await act(`/api/lists/${list.id}/items`, "POST", { kind, id });
    setBusy(null);
    if (!result.ok && result.status !== 409) return;
    setLists((ls) => ls?.map((l) => (l.id === list.id ? { ...l, contains: !list.contains, count: l.count + (list.contains ? -1 : 1) } : l)) ?? null);
    toast({ title: list.contains ? `Removed from ${list.title}` : `Added to ${list.title}`, description: title });
  }

  async function create() {
    if (!newTitle.trim()) return;
    setBusy("new");
    const result = await act<{ id: string; title: string; visibility: string }>("/api/lists", "POST", { title: newTitle.trim(), firstTitle: { kind, id } });
    setBusy(null);
    if (!result.ok || !result.data) return;
    setLists((ls) => [{ ...result.data!, count: 1, contains: true }, ...(ls ?? [])]);
    setNewTitle("");
    toast({ title: `Added to ${result.data.title}`, description: title, action: undefined });
  }

  if (status !== "authenticated") {
    return (
      <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Add to a list" asChild>
        <Link href="/auth/signin">
          <ListPlus className="h-4 w-4" />
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu onOpenChange={(open) => open && load()}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Add to a list">
          <ListPlus className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Add to list</p>
        {lists === null ? (
          <p className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading your lists…
          </p>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            {lists.map((list) => (
              <DropdownMenuItem
                key={list.id}
                onSelect={(e) => {
                  e.preventDefault();
                  void toggle(list);
                }}
                className="items-center"
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                  {busy === list.id ? <Loader2 className="h-4 w-4 animate-spin" /> : list.contains ? <Check className="h-4 w-4 text-primary" /> : null}
                </span>
                <span className="min-w-0 flex-1 truncate">{list.title}</span>
                {list.visibility === "PRIVATE" && <Lock className="h-3 w-3 text-muted-foreground" aria-label="Private" />}
                <span className="text-xs tabular-nums text-muted-foreground">{list.count}</span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
          className="mt-1 flex gap-1.5 border-t border-white/10 p-2"
          onKeyDown={(e) => e.stopPropagation()}
        >
          <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="New list…" maxLength={100} className="h-8 text-sm" aria-label="New list name" />
          <Button type="submit" size="sm" disabled={!newTitle.trim() || busy === "new"} aria-label="Create list with this title">
            {busy === "new" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </Button>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
