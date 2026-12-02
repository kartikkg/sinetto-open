"use client";
import { APP_NAME, APP_SLUG } from "@/lib/brand";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import type { WrappedData } from "@/lib/wrapped";
import { DEFAULT_SHARE_THEME, shareTheme, type ShareTheme } from "@/lib/share-themes";
import { buildSlides, hours } from "./slides";

/** How long each slide stays up before moving on. */
const SLIDE_SECONDS = 7;
const THEME_KEY = "sinetto-share-theme";

/**
 * The year in review as full-screen stories: tap the right side (or swipe
 * left) to go on, the left side to go back, hold to pause. Keyboard: arrows,
 * space, Escape. The last slide waits for you.
 */
export function WrappedStory({ data }: { data: WrappedData }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [run, setRun] = useState(0);
  const press = useRef<{ x: number; y: number; t: number } | null>(null);
  const holdTimer = useRef<number | null>(null);
  const frame = useRef<HTMLDivElement>(null);

  const [theme, setTheme] = useState<ShareTheme>(DEFAULT_SHARE_THEME);
  const [sharing, setSharing] = useState(false);
  // The card for the chosen theme, fetched ahead: some browsers only open the
  // share sheet straight after a tap, not after waiting for a download.
  const card = useRef<{ key: string; file: Promise<File | null> } | null>(null);

  // Keyboard users start inside the stories, so arrows and Escape work at once.
  useEffect(() => frame.current?.focus(), []);

  // The last theme picked.
  useEffect(() => {
    try {
      const saved = shareTheme(localStorage.getItem(THEME_KEY));
      if (saved) setTheme(saved);
    } catch {
      // Storage unavailable: the classic look it is.
    }
  }, []);

  const cardFile = useCallback(
    (t: ShareTheme) => {
      const key = `${data.year}:${t.key}`;
      if (card.current?.key !== key) {
        const file = fetch(`/api/wrapped/card?year=${data.year}&theme=${t.key}`)
          .then((res) => (res.ok ? res.blob() : null))
          .then((blob) => (blob ? new File([blob], `${APP_SLUG}-wrapped-${data.year}.png`, { type: "image/png" }) : null))
          .catch(() => null)
          .then((made) => {
            // A failed card isn't kept, so the next tap tries again.
            if (!made && card.current?.key === key) card.current = null;
            return made;
          });
        card.current = { key, file };
      }
      return card.current.file;
    },
    [data.year]
  );

  const pickTheme = useCallback(
    (t: ShareTheme) => {
      setTheme(t);
      try {
        localStorage.setItem(THEME_KEY, t.key);
      } catch {
        // Not remembered; fine.
      }
    },
    []
  );

  const shareText = useCallback(() => {
    const lines = [
      `My ${data.year} on ${APP_NAME}: ${hours(data.minutes)} of watching.`,
      data.topShows[0] && `Top series: ${data.topShows[0].name}.`,
      data.topGenres[0] && `Top genre: ${data.topGenres[0].name}.`,
      `I'm ${data.personality.title}.`,
    ].filter(Boolean);
    return lines.join(" ");
  }, [data]);

  const share = useCallback(async () => {
    const text = shareText();
    setSharing(true);
    try {
      const file = await cardFile(theme);
      if (file) {
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: `My ${data.year} Wrapped`, text });
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") return;
            // Not allowed any more (the tap was too long ago): save it instead.
          }
        }
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        toast({ title: "Card saved", description: "Post the image anywhere to share your year." });
        return;
      }
      // No image (offline, or the server said no): share the words instead.
      if (navigator.share) {
        await navigator.share({ title: `My ${data.year} Wrapped`, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast({ title: "Copied to your clipboard", description: "Paste it anywhere to share your year." });
    } catch {
      // Share sheet dismissed.
    } finally {
      setSharing(false);
    }
  }, [cardFile, data.year, shareText, theme]);

  const slides = useMemo(
    () =>
      buildSlides(data, {
        onShare: () => void share(),
        onReplay: () => {
          setIndex(0);
          setPaused(false);
          setRun((r) => r + 1);
        },
        theme,
        onTheme: pickTheme,
        sharing,
      }),
    [data, share, theme, pickTheme, sharing]
  );

  const last = slides.length - 1;

  // On the summary slide, get the card ready for the Share button.
  useEffect(() => {
    if (index === last) void cardFile(theme);
  }, [index, last, theme, cardFile]);
  const close = useCallback(() => router.push("/statistics"), [router]);
  const next = useCallback(() => setIndex((i) => Math.min(i + 1, last)), [last]);
  const prev = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);

  // The page behind shouldn't scroll while the stories are open.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "Escape") close();
      else if (e.key === " " && (e.target as HTMLElement)?.tagName !== "BUTTON") {
        e.preventDefault();
        setPaused((p) => !p);
      } else return;
    };
    const onVisibility = () => document.hidden && setPaused(true);
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [next, prev, close]);

  // Tap left third = back, elsewhere = forward; a long press only pauses; a
  // horizontal swipe moves in its direction. Taps on buttons are left alone.
  function onPointerDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("button, a")) return;
    press.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    holdTimer.current = window.setTimeout(() => setHeld(true), 220);
  }

  function onPointerUp(e: React.PointerEvent) {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    const start = press.current;
    press.current = null;
    const wasHeld = held;
    setHeld(false);
    if (!start || wasHeld) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next();
      else prev();
      return;
    }
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      if (e.clientX - rect.left < rect.width / 3) prev();
      else next();
    }
  }

  const slide = slides[index];
  const stopped = paused || held || index === last;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Your ${data.year} Wrapped`}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black text-white"
    >
      <div
        ref={frame}
        tabIndex={-1}
        className="relative flex h-[100svh] w-full flex-col overflow-hidden bg-black outline-none sm:h-[min(92svh,860px)] sm:max-w-md sm:rounded-3xl sm:shadow-2xl"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          press.current = null;
          setHeld(false);
        }}
      >
        {/* Each slide's colour fades in over the last one's. */}
        <AnimatePresence initial={false}>
          <m.div
            key={slide.id}
            aria-hidden
            className={cn("absolute inset-0 bg-gradient-to-br", slide.tone)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7 }}
          />
        </AnimatePresence>
        <Glow key={slide.id} />

        {/* Progress, one segment per slide */}
        <div className="pt-safe relative z-10 flex gap-1 px-3 pt-3">
          {slides.map((s, i) => (
            <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              {(i < index || (i === index && index === last)) && <div className="h-full w-full bg-white" />}
              {i === index && index !== last && (
                <div
                  key={`${run}-${index}`}
                  className="wrapped-progress h-full w-full origin-left bg-white"
                  style={{ animationDuration: `${SLIDE_SECONDS}s`, animationPlayState: stopped ? "paused" : "running" }}
                  onAnimationEnd={next}
                />
              )}
            </div>
          ))}
        </div>

        <div className="relative z-10 flex items-center justify-between px-3 pt-3">
          <span className="text-xs font-bold uppercase tracking-widest text-white/80">
            {index + 1} / {slides.length}
          </span>
          <div className="flex items-center gap-1">
            {index !== last && (
              <button
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? "Play" : "Pause"}
                className="flex h-10 w-10 items-center justify-center rounded-full can-hover:hover:bg-white/15"
              >
                {paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
              </button>
            )}
            <button onClick={close} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full can-hover:hover:bg-white/15">
              <X className="h-6 w-6" />
            </button>
          </div>
        </div>

        <div aria-live="polite" className="relative z-10 flex flex-1 flex-col justify-center px-7 pb-16">
          <AnimatePresence mode="wait">
            <m.div
              key={`${run}-${slide.id}`}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              transition={{ duration: 0.3 }}
            >
              {slide.render()}
            </m.div>
          </AnimatePresence>
        </div>

        {data.partial && index === 0 && (
          <p className="pb-safe relative z-10 px-7 pb-6 text-xs text-white/70">
            {data.year} isn&apos;t over — this covers what you&apos;ve logged so far.
          </p>
        )}

        {/* Buttons for keyboard and screen-reader users; tapping works for everyone else. */}
        <button onClick={prev} disabled={index === 0} aria-label="Previous" className="sr-only focus:not-sr-only focus:absolute focus:bottom-4 focus:left-4 focus:z-20 focus:rounded-full focus:bg-white/20 focus:p-2">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button onClick={next} disabled={index === last} aria-label="Next" className="sr-only focus:not-sr-only focus:absolute focus:bottom-4 focus:right-4 focus:z-20 focus:rounded-full focus:bg-white/20 focus:p-2">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

/** Two soft blobs drifting behind each slide. Still for reduced-motion users. */
function Glow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <m.div
        className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-white/20 blur-3xl"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1, x: [0, 40, 0], y: [0, 30, 0] }}
        transition={{ opacity: { duration: 1 }, scale: { duration: 1 }, x: { duration: 12, repeat: Infinity, ease: "easeInOut" }, y: { duration: 12, repeat: Infinity, ease: "easeInOut" } }}
      />
      <m.div
        className="absolute -bottom-32 -right-20 h-80 w-80 rounded-full bg-black/25 blur-3xl"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, x: [0, -30, 0], y: [0, -40, 0] }}
        transition={{ opacity: { duration: 1 }, x: { duration: 14, repeat: Infinity, ease: "easeInOut" }, y: { duration: 14, repeat: Infinity, ease: "easeInOut" } }}
      />
    </div>
  );
}
