"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { X } from "lucide-react";
import { Pop } from "@/components/motion/pop";
import { toast, ToastAction } from "@/components/ui/toaster";
import { inOrder } from "@/lib/in-order";
import { REACTIONS, type ReactionKind, type ReactionRef, type ReactionSummary } from "@/lib/community/reaction-kinds";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

const keyOf = (t: ReactionRef) => (t.kind === "movie" ? `movie:${t.id}` : `episode:${t.id}:${t.season}:${t.episode}`);

function send(target: ReactionRef, reaction: ReactionKind | null) {
  return inOrder(`reaction:${keyOf(target)}`, () =>
    fetch("/api/reactions", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, reaction }) })
  );
}

function useSignInPrompt() {
  const router = useRouter();
  return () =>
    toast({
      title: "Sign in to react",
      description: "Say how a film or an episode made you feel.",
      action: (
        <ToastAction altText="Sign in" onClick={() => router.push(`/auth/signin?callbackUrl=${encodeURIComponent(location.pathname)}`)}>
          Sign in
        </ToastAction>
      ),
    });
}

/**
 * How a film or episode made people feel: one tap to react (again to take it
 * back, another to change it), with everyone's counts. `prompt` asks "How was
 * it?" (right after it's marked watched).
 */
export function ReactionBar({ target, initial, prompt = false }: { target: ReactionRef; initial: ReactionSummary; prompt?: boolean }) {
  const { status } = useSession();
  const askToSignIn = useSignInPrompt();
  const [summary, setSummary] = useState(initial);
  const [pops, setPops] = useState<Partial<Record<ReactionKind, number>>>({});
  const latest = useRef(summary);
  latest.current = summary;
  const bar = useRef<HTMLDivElement>(null);

  // When it starts asking, make sure it's in view (not under a toast at the bottom).
  useEffect(() => {
    const el = bar.current;
    if (!prompt || !el) return;
    const { bottom } = el.getBoundingClientRect();
    if (bottom > window.innerHeight - 180) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    }
  }, [prompt]);

  async function choose(kind: ReactionKind) {
    if (status === "unauthenticated") return askToSignIn();
    const before = latest.current;
    const next = before.mine === kind ? null : kind;
    const counts = { ...before.counts };
    if (before.mine) counts[before.mine] = Math.max(0, (counts[before.mine] ?? 1) - 1);
    if (next) counts[next] = (counts[next] ?? 0) + 1;
    const optimistic = { counts, mine: next, total: before.total - (before.mine ? 1 : 0) + (next ? 1 : 0) };
    setSummary(optimistic);
    if (next) {
      setPops((p) => ({ ...p, [next]: (p[next] ?? 0) + 1 }));
      haptic();
    }
    const res = await send(target, next).catch(() => null);
    if (res?.ok) {
      const saved = (await res.json()) as ReactionSummary;
      // Newer taps may have happened meanwhile; only the last answer is shown.
      if (latest.current === optimistic) setSummary(saved);
      return;
    }
    if (latest.current === optimistic) setSummary(before);
    if (res?.status === 401) askToSignIn();
    else toast({ title: "Couldn't save your reaction", description: "Check your connection and try again.", variant: "destructive" });
  }

  const top = REACTIONS.filter((r) => (summary.counts[r.kind] ?? 0) > 0).sort((a, b) => (summary.counts[b.kind] ?? 0) - (summary.counts[a.kind] ?? 0))[0];

  return (
    <div ref={bar} className="scroll-mt-24 space-y-2" id="react">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className={cn("font-medium transition-colors", prompt && !summary.mine ? "text-primary" : "text-white/70")}>
          {prompt && !summary.mine ? "How was it?" : "How did it feel?"}
        </span>
        {top && (
          <span className="text-xs text-muted-foreground">
            Mostly {top.emoji} {top.label.toLowerCase()} · {summary.total} {summary.total === 1 ? "reaction" : "reactions"}
          </span>
        )}
      </p>
      <div role="group" aria-label="Reactions" className={cn("flex flex-wrap gap-1.5", prompt && !summary.mine && "flash-highlight rounded-xl")}>
        {REACTIONS.map((r) => {
          const count = summary.counts[r.kind] ?? 0;
          const mine = summary.mine === r.kind;
          return (
            <button
              key={r.kind}
              type="button"
              onClick={() => void choose(r.kind)}
              aria-pressed={mine}
              aria-label={`${r.label}${count ? `, ${count} ${count === 1 ? "person" : "people"}` : ""}`}
              title={r.label}
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                mine ? "border-primary/60 bg-primary/15 text-white" : "border-border bg-card text-muted-foreground can-hover:hover:bg-white/5 can-hover:hover:text-white"
              )}
            >
              <Pop trigger={pops[r.kind] ?? 0} burstClassName="border-primary">
                <span className="text-base leading-none" aria-hidden>
                  {r.emoji}
                </span>
              </Pop>
              {count > 0 && <span className="tabular-nums text-xs">{count}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The quick "How was it?" under an episode just marked watched, in a season's
 * list. Goes away after a reaction, when dismissed, or after a while.
 */
export function QuickReactions({ target, onDone }: { target: ReactionRef; onDone: () => void }) {
  const { status } = useSession();
  const askToSignIn = useSignInPrompt();
  const [picked, setPicked] = useState<ReactionKind | null>(null);

  useEffect(() => {
    const timer = setTimeout(onDone, picked ? 1500 : 20_000);
    return () => clearTimeout(timer);
  }, [picked, onDone]);

  async function choose(kind: ReactionKind) {
    if (status === "unauthenticated") {
      askToSignIn();
      onDone();
      return;
    }
    setPicked(kind);
    haptic();
    const res = await send(target, kind).catch(() => null);
    if (!res?.ok) {
      setPicked(null);
      toast({ title: "Couldn't save your reaction", description: "Check your connection and try again.", variant: "destructive" });
    }
  }

  return (
    <m.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden"
    >
      <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg bg-white/[0.04] p-2">
        <AnimatePresence mode="wait" initial={false}>
          {picked ? (
            <m.p key="thanks" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-1 text-xs text-muted-foreground">
              {REACTIONS.find((r) => r.kind === picked)?.emoji} Noted.
            </m.p>
          ) : (
            <m.div key="ask" initial={false} exit={{ opacity: 0 }} className="flex flex-wrap items-center gap-1.5">
              <span className="px-1 text-xs font-medium text-primary">How was it?</span>
              {REACTIONS.map((r) => (
                <button
                  key={r.kind}
                  type="button"
                  onClick={() => void choose(r.kind)}
                  aria-label={r.label}
                  title={r.label}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-base transition-transform can-hover:hover:scale-110 can-hover:hover:bg-white/10 active:scale-90"
                >
                  <span aria-hidden>{r.emoji}</span>
                </button>
              ))}
              <button type="button" onClick={onDone} aria-label="Not now" className="ml-auto rounded p-1 text-muted-foreground hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </m.div>
  );
}
