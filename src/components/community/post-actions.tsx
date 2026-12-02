"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Flag, Heart, Link2, MessageCircle, MoreHorizontal, Quote, Repeat2, Share2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast, ToastAction } from "@/components/ui/toaster";
import { ReportDialog } from "@/components/social/report-dialog";
import { useSocialAction } from "@/lib/social/client";
import { inOrder } from "@/lib/in-order";
import { cn } from "@/lib/utils";
import { Pop } from "@/components/motion/pop";
import { Composer } from "./composer";

export interface ActionablePost {
  id: string;
  author: { username: string | null; name: string | null };
  /** A line of the post, shown above the reply or quote box. */
  preview: string;
  counts: { likes: number; replies: number; reposts: number };
  liked: boolean;
  reposted: boolean;
  mine: boolean;
  /** Someone else's, which the viewer may take down (moderating). */
  removable?: boolean;
}

const compact = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n));

/**
 * A toggle whose taps show at once but reach the server one at a time, ending
 * on the last one (see lib/in-order.ts), with the server's count once it's settled.
 */
function useToggle(url: string, initial: boolean, initialCount: number, countKey: "likes" | "reposts") {
  const act = useSocialAction();
  const [on, setOn] = useState(initial);
  const [count, setCount] = useState(initialCount);
  const wanted = useRef(initial);
  const saved = useRef({ on: initial, count: initialCount });
  const syncing = useRef(false);

  async function sync() {
    if (syncing.current) return;
    syncing.current = true;
    while (wanted.current !== saved.current.on) {
      const sending = wanted.current;
      const result = await inOrder(url, () => act<Record<string, number>>(url, sending ? "POST" : "DELETE"));
      if (!result.ok) {
        wanted.current = saved.current.on;
        setOn(saved.current.on);
        setCount(saved.current.count);
        break;
      }
      saved.current = { on: sending, count: result.data?.[countKey] ?? saved.current.count + (sending ? 1 : -1) };
      if (wanted.current === sending) setCount(saved.current.count);
    }
    syncing.current = false;
  }

  function toggle() {
    const next = !wanted.current;
    wanted.current = next;
    setOn(next);
    setCount((c) => c + (next ? 1 : -1));
    void sync();
    return next;
  }
  return { on, count, toggle };
}

/** Reply, repost or quote, like, share, and a menu with delete or report. */
export function PostActions({ post, member }: { post: ActionablePost; member: boolean }) {
  const router = useRouter();
  const act = useSocialAction();
  const like = useToggle(`/api/posts/${post.id}/like`, post.liked, post.counts.likes, "likes");
  const repost = useToggle(`/api/posts/${post.id}/repost`, post.reposted, post.counts.reposts, "reposts");
  const [replying, setReplying] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [pop, setPop] = useState(0);

  /** Actions need a community profile; say so instead of failing. */
  function needsMember() {
    if (member) return false;
    toast({
      title: "Join the community to do that",
      description: "Sign in and choose a username to post, reply, like and repost.",
      action: (
        <ToastAction altText="Join" onClick={() => router.push(`/join?next=${encodeURIComponent(location.pathname)}`)}>
          Join
        </ToastAction>
      ),
    });
    return true;
  }

  async function share() {
    const url = new URL(`/posts/${post.id}`, location.origin).toString();
    try {
      if (navigator.share) {
        await navigator.share({ url, title: `Post by ${post.author.name || `@${post.author.username}`}` });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast({ title: "Link copied" });
    } catch {
      // Share sheet closed.
    }
  }

  async function remove() {
    if (!window.confirm(post.mine ? "Delete this post? This can't be undone." : "Take this post down? Nobody will see it any more.")) return;
    const result = await act(`/api/posts/${post.id}`, "DELETE");
    if (!result.ok) return;
    toast({ title: post.mine ? "Post deleted" : "Post taken down" });
    router.refresh();
  }

  const button = "inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-2 text-sm text-muted-foreground transition-colors";

  return (
    <div className="-ml-2 mt-2 flex items-center gap-1 sm:gap-4">
      <button type="button" className={cn(button, "hover:bg-sky-400/10 hover:text-sky-300")} aria-label={`Reply (${post.counts.replies})`} onClick={() => !needsMember() && setReplying(true)}>
        <MessageCircle className="h-4 w-4" />
        {post.counts.replies > 0 && <span className="tabular-nums">{compact(post.counts.replies)}</span>}
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(button, "hover:bg-emerald-400/10 hover:text-emerald-300", repost.on && "text-emerald-400")}
            aria-label={`Repost (${repost.count})`}
            aria-pressed={repost.on}
          >
            <Repeat2 className="h-4 w-4" />
            {repost.count > 0 && <span className="tabular-nums">{compact(repost.count)}</span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          {!post.mine && (
            <DropdownMenuItem onSelect={() => !needsMember() && repost.toggle()}>
              <Repeat2 className="h-4 w-4" /> {repost.on ? "Undo repost" : "Repost"}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => !needsMember() && setQuoting(true)}>
            <Quote className="h-4 w-4" /> Quote
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        type="button"
        className={cn(button, "hover:bg-rose-400/10 hover:text-rose-300", like.on && "text-rose-400")}
        aria-label={`Like (${like.count})`}
        aria-pressed={like.on}
        onClick={() => {
          if (needsMember()) return;
          if (like.toggle()) setPop((p) => p + 1);
        }}
      >
        <Pop trigger={pop} burstClassName="border-rose-400">
          <Heart className={cn("h-4 w-4", like.on && "fill-current")} />
        </Pop>
        {like.count > 0 && <span className="tabular-nums">{compact(like.count)}</span>}
      </button>

      <button type="button" className={cn(button, "hover:bg-white/10 hover:text-white")} aria-label="Share" onClick={share}>
        <Share2 className="h-4 w-4" />
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={cn(button, "ml-auto hover:bg-white/10 hover:text-white")} aria-label="More">
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem
            onSelect={async () => {
              await navigator.clipboard.writeText(new URL(`/posts/${post.id}`, location.origin).toString()).catch(() => {});
              toast({ title: "Link copied" });
            }}
          >
            <Link2 className="h-4 w-4" /> Copy link
          </DropdownMenuItem>
          {post.mine ? (
            <DropdownMenuItem onSelect={remove} className="text-destructive">
              <Trash2 className="h-4 w-4" /> Delete
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => !needsMember() && setReporting(true)}>
              <Flag className="h-4 w-4" /> Report
            </DropdownMenuItem>
          )}
          {post.removable && (
            <DropdownMenuItem onSelect={remove} className="text-destructive">
              <Trash2 className="h-4 w-4" /> Take down
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={replying} onOpenChange={setReplying}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reply to {post.author.name || `@${post.author.username}`}</DialogTitle>
          </DialogHeader>
          {post.preview && <p className="line-clamp-3 border-l-2 border-white/15 pl-3 text-sm text-muted-foreground">{post.preview}</p>}
          <Composer
            compact
            autoFocus
            allowTitle={false}
            parentId={post.id}
            placeholder="Write your reply"
            submitLabel="Reply"
            onPosted={() => {
              setReplying(false);
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={quoting} onOpenChange={setQuoting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quote this post</DialogTitle>
          </DialogHeader>
          <Composer
            compact
            autoFocus
            quoteOfId={post.id}
            placeholder="Add your thoughts"
            onPosted={() => {
              setQuoting(false);
              router.refresh();
            }}
          />
          {post.preview && (
            <p className="line-clamp-3 rounded-lg border border-white/10 p-3 text-sm text-muted-foreground">
              <span className="font-medium text-white">{post.author.name || `@${post.author.username}`}</span> · {post.preview}
            </p>
          )}
        </DialogContent>
      </Dialog>

      <ReportDialog open={reporting} onOpenChange={setReporting} target="POST" targetId={post.id} />
    </div>
  );
}
