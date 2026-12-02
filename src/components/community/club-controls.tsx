"use client";

import { useId, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Crown, Loader2, MoreHorizontal, Pencil, Plus, Shield, ShieldOff, Trash2, UserMinus, Ban, Undo2, Clapperboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";
import { getImageUrl } from "@/lib/tmdb-images";
import { TitlePicker, type TitleChoice } from "./composer";

type Role = "OWNER" | "MOD" | "MEMBER" | "BANNED";

interface ClubDetails {
  name: string;
  topic: string | null;
  description: string;
}

function ClubForm({ initial, submitLabel, onSubmit }: { initial: ClubDetails; submitLabel: string; onSubmit: (d: ClubDetails) => Promise<void> }) {
  const id = useId();
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const field = "w-full rounded-lg border border-border bg-secondary px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        await onSubmit(d);
        setBusy(false);
      }}
    >
      <div className="space-y-1.5">
        <label htmlFor={`${id}-name`} className="text-sm font-medium">
          Name
        </label>
        <input id={`${id}-name`} required minLength={3} maxLength={60} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Midnight Horror Society" className={`${field} h-10`} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-topic`} className="text-sm font-medium">
          Topic <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <input id={`${id}-topic`} maxLength={30} value={d.topic ?? ""} onChange={(e) => setD({ ...d, topic: e.target.value })} placeholder="Horror, Kurosawa, A24…" className={`${field} h-10`} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-about`} className="text-sm font-medium">
          What it&apos;s about
        </label>
        <textarea id={`${id}-about`} maxLength={500} rows={3} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} placeholder="Who it's for and what you'll watch together." className={`${field} py-2`} />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={busy || d.name.trim().length < 3}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** "Start a club" on the clubs page. */
export function NewClubButton({ member }: { member: boolean }) {
  const act = useSocialAction();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => {
          if (!member) {
            router.push("/join?next=/clubs");
            return;
          }
          setOpen(true);
        }}
      >
        <Plus className="h-4 w-4" /> Start a club
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start a club</DialogTitle>
            <DialogDescription>A place for people who love the same films. You&apos;ll run it: pick the week&apos;s watch and look after the conversation.</DialogDescription>
          </DialogHeader>
          <ClubForm
            initial={{ name: "", topic: "", description: "" }}
            submitLabel="Start it"
            onSubmit={async (d) => {
              const result = await act<{ slug: string }>("/api/clubs", "POST", d);
              if (!result.ok || !result.data) return;
              setOpen(false);
              router.push(`/clubs/${result.data.slug}`);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The owner's menu on a club: edit it or delete it. */
export function ClubOwnerMenu({ slug, details, canEdit }: { slug: string; details: ClubDetails; canEdit: boolean }) {
  const act = useSocialAction();
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  async function remove() {
    if (!window.confirm(`Delete ${details.name}? Its posts and picks go with it. This can't be undone.`)) return;
    const result = await act(`/api/clubs/${slug}`, "DELETE");
    if (!result.ok) return;
    toast({ title: "Club deleted", description: details.name });
    router.push("/clubs");
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Club settings">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {canEdit && (
            <DropdownMenuItem onSelect={() => setEditing(true)}>
              <Pencil className="h-4 w-4" /> Edit club
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={remove} className="text-destructive">
            <Trash2 className="h-4 w-4" /> Delete club
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit club</DialogTitle>
          </DialogHeader>
          <ClubForm
            initial={details}
            submitLabel="Save"
            onSubmit={async (d) => {
              const result = await act(`/api/clubs/${slug}`, "PATCH", d);
              if (!result.ok) return;
              setEditing(false);
              toast({ title: "Club updated" });
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Join or leave. The owner can't leave (they hand the club on or delete it). */
export function JoinClubButton({ slug, name, role }: { slug: string; name: string; role: Role | null }) {
  const act = useSocialAction();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (role === "OWNER") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1.5 text-sm font-medium text-primary">
        <Crown className="h-4 w-4" /> You run this club
      </span>
    );
  }
  if (role === "BANNED") return <span className="text-sm text-muted-foreground">You can&apos;t join this club.</span>;
  const joined = role === "MOD" || role === "MEMBER";
  return (
    <Button
      variant={joined ? "outline" : "default"}
      disabled={busy}
      onClick={async () => {
        if (joined && !window.confirm(`Leave ${name}?`)) return;
        setBusy(true);
        const result = await act(`/api/clubs/${slug}/membership`, joined ? "DELETE" : "POST");
        setBusy(false);
        if (!result.ok) return;
        toast({ title: joined ? `You left ${name}` : `Welcome to ${name}` });
        router.refresh();
      }}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {joined ? "Leave" : "Join club"}
    </Button>
  );
}

/** For the owner and moderators: set (or clear) this week's film or series. */
export function PickEditor({ slug, hasPick }: { slug: string; hasPick: boolean }) {
  const act = useSocialAction();
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState<TitleChoice | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!title || busy) return;
    setBusy(true);
    const result = await act(`/api/clubs/${slug}/pick`, "PUT", { title: { kind: title.kind, id: title.id }, note });
    setBusy(false);
    if (!result.ok) return;
    setOpen(false);
    setTitle(null);
    setNote("");
    toast({ title: "This week's pick is set", description: title.name });
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant={hasPick ? "outline" : "default"} size="sm" onClick={() => setOpen(true)}>
          <Clapperboard className="h-4 w-4" /> {hasPick ? "Change the pick" : "Pick this week's watch"}
        </Button>
        {hasPick && (
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              if (!window.confirm("Clear this week's pick?")) return;
              const result = await act(`/api/clubs/${slug}/pick`, "DELETE");
              if (result.ok) router.refresh();
            }}
          >
            Clear
          </Button>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>This week&apos;s pick</DialogTitle>
            <DialogDescription>Everyone in the club hears about it.</DialogDescription>
          </DialogHeader>
          {title ? (
            <div className="flex items-center gap-3 rounded-xl border border-white/10 p-2">
              <span className="relative h-16 w-11 shrink-0 overflow-hidden rounded bg-secondary">
                {title.posterPath && <Image src={getImageUrl(title.posterPath, "w92")} alt="" fill sizes="44px" className="object-cover" />}
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-medium">{title.name}</span>
                <span className="text-xs text-muted-foreground">
                  {title.kind === "movie" ? "Film" : "Series"}
                  {title.year ? ` · ${title.year}` : ""}
                </span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => setTitle(null)}>
                Change
              </Button>
            </div>
          ) : (
            <TitlePicker onPick={setTitle} onClose={() => setOpen(false)} />
          )}
          <div className="space-y-1.5">
            <label htmlFor={`${id}-note`} className="text-sm font-medium">
              A note <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id={`${id}-note`}
              rows={2}
              maxLength={280}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why this one? When are you talking about it?"
              className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <DialogFooter>
            <Button onClick={save} disabled={!title || busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Set the pick
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** What the owner (or a moderator) can do about one member. */
export function MemberMenu({ slug, userId, name, role, mine }: { slug: string; userId: string; name: string; role: Role; mine: Role }) {
  const act = useSocialAction();
  const router = useRouter();
  const owner = mine === "OWNER";
  if (role === "OWNER" || (!owner && role !== "MEMBER" && role !== "BANNED")) return null;

  async function change(next: Role, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    const result = await act(`/api/clubs/${slug}/members/${userId}`, "PATCH", { role: next });
    if (result.ok) router.refresh();
  }
  async function remove(confirmText: string) {
    if (!window.confirm(confirmText)) return;
    const result = await act(`/api/clubs/${slug}/members/${userId}`, "DELETE");
    if (result.ok) router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="rounded-md p-1.5 text-muted-foreground hover:bg-white/10 hover:text-white" aria-label={`Manage ${name}`}>
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {role === "BANNED" ? (
          <DropdownMenuItem onSelect={() => remove(`Lift ${name}'s ban? They'll be able to join again.`)}>
            <Undo2 className="h-4 w-4" /> Lift the ban
          </DropdownMenuItem>
        ) : (
          <>
            {owner && role === "MEMBER" && (
              <DropdownMenuItem onSelect={() => change("MOD")}>
                <Shield className="h-4 w-4" /> Make moderator
              </DropdownMenuItem>
            )}
            {owner && role === "MOD" && (
              <DropdownMenuItem onSelect={() => change("MEMBER")}>
                <ShieldOff className="h-4 w-4" /> Remove as moderator
              </DropdownMenuItem>
            )}
            {owner && (
              <DropdownMenuItem onSelect={() => change("OWNER", `Hand the club to ${name}? You'll stay on as a moderator.`)}>
                <Crown className="h-4 w-4" /> Hand the club over
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => remove(`Remove ${name} from the club? They can join again.`)}>
              <UserMinus className="h-4 w-4" /> Remove from club
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => change("BANNED", `Ban ${name}? They won't be able to post or join again until you lift it.`)} className="text-destructive">
              <Ban className="h-4 w-4" /> Ban
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
