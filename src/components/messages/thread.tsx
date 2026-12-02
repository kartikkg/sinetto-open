"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { Film, Loader2, Send, Tv } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getImageUrl } from "@/lib/tmdb-images";
import { useSocialAction } from "@/lib/social/client";
import type { MessageView } from "@/lib/social/messages";
import { cn } from "@/lib/utils";
import { PosterStack } from "@/components/social/cards";

const POLL_MS = 4000;

function time(iso: string) {
  const d = new Date(iso);
  const sameDay = new Date().toDateString() === d.toDateString();
  return d.toLocaleString(undefined, sameDay ? { hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function Attachment({ a }: { a: NonNullable<MessageView["attachment"]> }) {
  if (a.kind === "unavailable") return <p className="rounded-lg border border-white/10 px-3 py-2 text-xs italic text-muted-foreground">{a.label}</p>;
  if (a.kind === "list") {
    return (
      <Link href={a.href} className="group block w-56 overflow-hidden rounded-lg border border-white/10 bg-black/20 hover:border-white/30">
        <PosterStack posters={a.posters} className="rounded-none" />
        <span className="block px-3 py-2 text-sm">
          <span className="block truncate font-semibold">{a.title}</span>
          <span className="text-xs text-muted-foreground">
            List{a.owner ? ` by @${a.owner}` : ""} · {a.count} titles
          </span>
        </span>
      </Link>
    );
  }
  const Icon = a.kind === "movie" ? Film : Tv;
  return (
    <Link href={a.href} className="flex w-60 items-center gap-3 rounded-lg border border-white/10 bg-black/20 p-2 hover:border-white/30">
      <span className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded bg-secondary">
        {a.posterPath ? <Image src={getImageUrl(a.posterPath, "w185")} alt="" fill sizes="48px" className="object-cover" /> : <Icon className="absolute inset-0 m-auto h-5 w-5 text-muted-foreground" />}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{a.title}</span>
        <span className="text-xs text-muted-foreground">
          {a.kind === "movie" ? "Film" : "Series"}
          {a.year ? ` · ${a.year}` : ""}
        </span>
      </span>
    </Link>
  );
}

/**
 * An open conversation. New messages arrive by polling every few seconds while
 * the tab is visible; reading them marks the conversation read.
 */
export function Thread({
  conversationId,
  initialMessages,
  initialOtherReadAt,
  canSend,
  cannotSendReason,
}: {
  conversationId: string;
  initialMessages: MessageView[];
  initialOtherReadAt: string | null;
  canSend: boolean;
  cannotSendReason?: string;
}) {
  const act = useSocialAction();
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [otherReadAt, setOtherReadAt] = useState(initialOtherReadAt);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  // Set at once (state isn't, until the next render), so a second Enter can't send the same message twice.
  const sendingRef = useRef(false);
  const bottom = useRef<HTMLLIElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // Times are shown in the reader's own zone and language, which the server doesn't know.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const latest = useRef(messages);
  latest.current = messages;
  // The history the page opened with just appears; messages after that pop in.
  const [openedWith] = useState(() => new Set(initialMessages.map((msg) => msg.id)));

  const scrollDown = useCallback((smooth: boolean) => bottom.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" }), []);

  // The box grows with the message instead of hiding it behind a scrollbar.
  const fit = useCallback(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, []);
  useEffect(() => scrollDown(false), [scrollDown]);

  const merge = useCallback((incoming: MessageView[]) => {
    if (incoming.length === 0) return false;
    const known = new Set(latest.current.map((m) => m.id));
    const fresh = incoming.filter((m) => !known.has(m.id));
    if (fresh.length === 0) return false;
    setMessages((ms) => [...ms, ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    return fresh.some((m) => !m.mine);
  }, []);

  useEffect(() => {
    let stopped = false;
    async function poll() {
      if (document.visibilityState !== "visible") return;
      const last = latest.current.at(-1);
      // A millisecond early, so a message sent in the same millisecond isn't skipped; duplicates are dropped.
      const after = last ? new Date(last.createdAt).getTime() - 1 : 0;
      try {
        const res = await fetch(`/api/messages/${conversationId}?after=${after}`, { cache: "no-store" });
        if (!res.ok || stopped) return;
        const data = (await res.json()) as { messages: MessageView[]; otherReadAt: string | null };
        setOtherReadAt(data.otherReadAt);
        if (merge(data.messages)) {
          scrollDown(true);
          void fetch(`/api/messages/${conversationId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "read" }) });
        }
      } catch {
        // Offline for a moment: the next poll catches up.
      }
    }
    const timer = setInterval(poll, POLL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [conversationId, merge, scrollDown]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    const result = await act<MessageView>(`/api/messages/${conversationId}`, "POST", { body: text });
    sendingRef.current = false;
    setSending(false);
    if (!result.ok || !result.data) return;
    setBody("");
    requestAnimationFrame(fit);
    merge([result.data]);
    scrollDown(true);
    router.refresh();
  }

  const lastMine = [...messages].reverse().find((m) => m.mine);
  const seen = lastMine && otherReadAt && new Date(otherReadAt) >= new Date(lastMine.createdAt);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ol className="flex-1 space-y-2 overflow-y-auto px-1 py-4" aria-live="polite">
        {messages.length === 0 && <li className="py-12 text-center text-sm text-muted-foreground">No messages yet. Say hi.</li>}
        {messages.map((msg, i) => {
          const previous = messages[i - 1];
          const gap = !previous || new Date(msg.createdAt).getTime() - new Date(previous.createdAt).getTime() > 15 * 60_000;
          return (
            <m.li
              key={msg.id}
              className={cn("flex flex-col", msg.mine ? "items-end" : "items-start")}
              initial={openedWith.has(msg.id) ? false : { opacity: 0, y: 14, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 520, damping: 30 }}
              style={{ transformOrigin: msg.mine ? "bottom right" : "bottom left" }}
            >
              {gap && <span className="my-2 min-h-[1rem] self-center text-[11px] text-muted-foreground">{mounted ? time(msg.createdAt) : ""}</span>}
              {msg.attachment && (
                <div className="mb-1">
                  <Attachment a={msg.attachment} />
                </div>
              )}
              {msg.body && (
                <p
                  className={cn(
                    "max-w-[80%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-sm",
                    msg.mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-secondary text-white"
                  )}
                  title={mounted ? time(msg.createdAt) : undefined}
                >
                  {msg.body}
                </p>
              )}
              {msg.id === lastMine?.id && seen && (
                <m.span initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} className="mt-0.5 text-[11px] text-muted-foreground">
                  Seen
                </m.span>
              )}
            </m.li>
          );
        })}
        <li ref={bottom} aria-hidden />
      </ol>

      {canSend ? (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-white/10 pt-3">
          <label htmlFor="message" className="sr-only">
            Message
          </label>
          <textarea
            id="message"
            ref={box}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              fit();
            }}
            onKeyDown={(e) => {
              // Enter sends on a computer. Not while a keyboard is still composing a word (Hindi,
              // Japanese and other input methods confirm with Enter), and not on touch screens,
              // where there's no Shift key for a new line and the Send button is right there.
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (window.matchMedia("(hover: none)").matches) return;
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }}
            maxLength={2000}
            rows={1}
            placeholder="Message…"
            className="max-h-40 min-h-[44px] flex-1 resize-none rounded-2xl border border-border bg-secondary px-4 py-2.5 text-sm placeholder:text-muted-foreground"
          />
          <Button type="submit" size="icon" className="h-11 w-11 rounded-full" disabled={sending || !body.trim()} aria-label="Send">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      ) : (
        <p className="border-t border-white/10 pt-3 text-center text-sm text-muted-foreground">{cannotSendReason}</p>
      )}
    </div>
  );
}
