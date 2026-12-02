"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { Bookmark, Check, Heart, Link2, Loader2, MoreHorizontal, Share2, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useSocialAction } from "@/lib/social/client";
import { Pop } from "@/components/motion/pop";
import { RollingNumber } from "@/components/motion/rolling-number";
import { Swap } from "@/components/motion/swap";
import { easeOut } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { ReportDialog } from "./report-dialog";
import type { ReportTarget } from "@/lib/social/moderation-reasons";

export function FollowButton({ username, following: initial, size = "default" }: { username: string; following: boolean; size?: "default" | "sm" }) {
  const act = useSocialAction();
  const router = useRouter();
  const [following, setFollowing] = useState(initial);
  const [busy, setBusy] = useState(false);
  // Goes up each time you follow, to fire the burst; loading as "Following" doesn't.
  const [bursts, setBursts] = useState(0);

  async function toggle() {
    const next = !following;
    setFollowing(next);
    if (next) setBursts((b) => b + 1);
    setBusy(true);
    const result = await act(`/api/users/${encodeURIComponent(username)}/follow`, next ? "POST" : "DELETE");
    setBusy(false);
    if (!result.ok) setFollowing(!next);
    else router.refresh();
  }

  return (
    <Button
      size={size}
      variant={following ? "outline" : "default"}
      onClick={toggle}
      disabled={busy}
      aria-pressed={following}
      className={cn("min-w-[6.5rem]", size === "sm" && "min-w-[5.5rem]")}
    >
      <Swap state={following}>
        {following ? (
          <Pop trigger={bursts} burstClassName="border-primary" sparkClassName="bg-primary">
            <Check className="h-4 w-4" />
          </Pop>
        ) : (
          <UserPlus className="h-4 w-4" />
        )}
        {following ? "Following" : "Follow"}
      </Swap>
    </Button>
  );
}

/** Like or save, with a count, rolled back if the server refuses. */
export function ToggleCountButton({
  endpoint,
  active: initialActive,
  count: initialCount,
  kind,
  disabled,
}: {
  endpoint: string;
  active: boolean;
  count: number;
  kind: "like" | "save";
  disabled?: boolean;
}) {
  const act = useSocialAction();
  const [active, setActive] = useState(initialActive);
  const [count, setCount] = useState(initialCount);
  const [pops, setPops] = useState(0);
  const Icon = kind === "like" ? Heart : Bookmark;
  const label = kind === "like" ? (active ? "Liked" : "Like") : active ? "Saved" : "Save";

  // Quick taps change the screen at once, but reach the server one at a time
  // and end on the last one: sent together, a like and an unlike could arrive
  // in either order and leave the button and the server disagreeing.
  const wanted = useRef(initialActive);
  const saved = useRef({ active: initialActive, count: initialCount });
  const syncing = useRef(false);

  async function sync() {
    if (syncing.current) return;
    syncing.current = true;
    while (wanted.current !== saved.current.active) {
      const sending = wanted.current;
      const result = await act<{ likes?: number; saves?: number }>(endpoint, sending ? "POST" : "DELETE");
      if (!result.ok) {
        // Back to what the server has.
        wanted.current = saved.current.active;
        setActive(saved.current.active);
        setCount(saved.current.count);
        break;
      }
      const serverCount = result.data?.likes ?? result.data?.saves;
      saved.current = { active: sending, count: serverCount ?? saved.current.count + (sending ? 1 : -1) };
      // The server's count, unless another tap is already on its way.
      if (wanted.current === sending) setCount(saved.current.count);
    }
    syncing.current = false;
  }

  function toggle() {
    const next = !wanted.current;
    wanted.current = next;
    setActive(next);
    if (next) setPops((p) => p + 1);
    setCount((c) => c + (next ? 1 : -1));
    void sync();
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggle}
      disabled={disabled}
      aria-pressed={active}
      className={cn("gap-1.5", active && (kind === "like" ? "border-rose-400/40 text-rose-400" : "border-primary/40 text-primary"))}
      title={disabled ? (kind === "like" ? "You can't like your own" : "It's yours") : undefined}
    >
      <Pop
        trigger={pops}
        burstClassName={kind === "like" ? "border-rose-400" : "border-primary"}
        sparkClassName={kind === "like" ? "bg-rose-400" : undefined}
      >
        <Icon className={cn("h-4 w-4 transition-colors", active && "fill-current")} />
      </Pop>
      {label}
      <RollingNumber value={count} className="text-muted-foreground" />
    </Button>
  );
}

export function ShareButton({ path, title }: { path: string; title: string }) {
  async function share() {
    const url = new URL(path, location.origin).toString();
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Cancelled, or not allowed here: fall back to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: "Link copied", description: url });
    } catch {
      toast({ title: "Copy this link", description: url });
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={share} className="gap-1.5">
      <Share2 className="h-4 w-4" />
      Share
    </Button>
  );
}

/** Deletes something after a confirm, then refreshes or goes elsewhere. */
export function DeleteButton({
  endpoint,
  confirmText,
  redirectTo,
  label = "Delete",
  variant = "ghost",
}: {
  endpoint: string;
  confirmText: string;
  redirectTo?: string;
  label?: string;
  variant?: "ghost" | "outline" | "destructive";
}) {
  const act = useSocialAction();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    const result = await act(endpoint, "DELETE");
    setBusy(false);
    if (!result.ok) return;
    if (redirectTo) router.push(redirectTo);
    router.refresh();
  }

  return (
    <Button variant={variant} size="sm" onClick={remove} disabled={busy} className="gap-1.5 text-muted-foreground hover:text-red-400">
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
      {label}
    </Button>
  );
}

/** "⋯" on someone else's profile, list, review or comment: report, and for people, block. */
export function MoreMenu({
  target,
  targetId,
  blockUsername,
  blocked,
  copyPath,
}: {
  target: ReportTarget;
  targetId: string;
  /** Offer block/unblock for this person. */
  blockUsername?: string;
  blocked?: boolean;
  copyPath?: string;
}) {
  const act = useSocialAction();
  const router = useRouter();
  const [reporting, setReporting] = useState(false);

  async function toggleBlock() {
    if (!blockUsername) return;
    if (!blocked && !window.confirm(`Block @${blockUsername}? You won't see each other's profiles, lists, reviews or comments, and any follows between you end.`)) return;
    const result = await act(`/api/users/${encodeURIComponent(blockUsername)}/block`, blocked ? "DELETE" : "POST");
    if (result.ok) {
      toast({ title: blocked ? `Unblocked @${blockUsername}` : `Blocked @${blockUsername}` });
      router.refresh();
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="More">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {copyPath && (
            <DropdownMenuItem
              onSelect={async () => {
                await navigator.clipboard.writeText(new URL(copyPath, location.origin).toString()).catch(() => {});
                toast({ title: "Link copied" });
              }}
            >
              <Link2 className="h-4 w-4" /> Copy link
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setReporting(true)}>Report</DropdownMenuItem>
          {blockUsername && (
            <DropdownMenuItem onSelect={toggleBlock} className="text-red-400">
              {blocked ? `Unblock @${blockUsername}` : `Block @${blockUsername}`}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ReportDialog open={reporting} onOpenChange={setReporting} target={target} targetId={targetId} />
    </>
  );
}

export function SpoilerText({ text, spoiler, className }: { text: string; spoiler: boolean; className?: string }) {
  const [shown, setShown] = useState(!spoiler);
  if (shown) {
    // A revealed spoiler comes into focus out of a blur; one that was never hidden just shows.
    return (
      <m.p
        initial={spoiler ? { opacity: 0, filter: "blur(10px)" } : false}
        animate={{ opacity: 1, filter: "blur(0px)" }}
        transition={{ duration: 0.6, ease: easeOut }}
        className={cn("whitespace-pre-line break-words", className)}
      >
        {text}
      </m.p>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setShown(true)}
      className="w-full rounded border border-amber-400/30 bg-amber-400/5 px-3 py-2 text-left text-sm text-amber-300 hover:bg-amber-400/10"
    >
      This review has spoilers. <span className="underline">Show it</span>
    </button>
  );
}
