"use client";

import { useEffect, useState } from "react";
import * as m from "motion/react-m";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

const POINTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * The user's rating, out of 10 in whole points, drawn as five stars with
 * halves. Each half star is its own button; hovering previews, choosing the
 * current rating again clears it. Arrow keys move the rating when focused.
 */
export function RatingStars({
  value,
  onChange,
  title,
  label = "Your rating",
}: {
  value: number | null;
  /** Called with the new rating, or null to clear. */
  onChange: (value: number | null) => void;
  title: string;
  label?: string;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const shown = preview ?? value ?? 0;
  // Choosing a rating sends a wave across the stars it fills. Hovering
  // doesn't, and neither does a rating that loads with the page.
  const [wave, setWave] = useState(0);
  const [waving, setWaving] = useState(false);
  useEffect(() => {
    if (!waving) return;
    const timer = setTimeout(() => setWaving(false), 600);
    return () => clearTimeout(timer);
  }, [waving, wave]);

  function choose(points: number | null) {
    if (points !== null) {
      setWave((w) => w + 1);
      setWaving(true);
      // The pointer is still over the star that was clicked; drop its preview
      // so the stars show the saved rating filling in.
      setPreview(null);
    }
    onChange(points);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.min(10, Math.max(0, (value ?? 0) + step));
    choose(next === 0 ? null : next);
  }

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-white/70">{label}</span>
      <div
        role="group"
        aria-label={`Rate ${title}`}
        className="flex"
        onMouseLeave={() => setPreview(null)}
        onKeyDown={onKeyDown}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const fill = shown >= star * 2 ? "full" : shown === star * 2 - 1 ? "half" : "empty";
          return (
            <span key={star} className="relative h-7 w-7 touch:h-10 touch:w-10">
              <Star className="absolute inset-0.5 h-6 w-6 text-white/35 touch:h-9 touch:w-9" />
              {fill !== "empty" && (
                <m.span
                  key={waving ? `wave-${wave}` : "still"}
                  className={cn("absolute inset-y-0 left-0 origin-center overflow-hidden", fill === "half" ? "w-1/2" : "w-full")}
                  initial={waving && !preview ? { scale: 0.3, opacity: 0, rotate: -35 } : false}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 520, damping: 14, delay: (star - 1) * 0.05 }}
                >
                  <Star className="ml-0.5 mt-0.5 h-6 w-6 fill-amber-400 text-amber-400 touch:h-9 touch:w-9" />
                </m.span>
              )}
              {POINTS.slice((star - 1) * 2, star * 2).map((points) => (
                <button
                  key={points}
                  type="button"
                  aria-label={`${points / 2} out of 5 stars`}
                  aria-pressed={value === points}
                  onMouseEnter={() => setPreview(points)}
                  onFocus={() => setPreview(points)}
                  onBlur={() => setPreview(null)}
                  onClick={() => choose(value === points ? null : points)}
                  className={cn(
                    "absolute inset-y-0 w-1/2 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-white",
                    points % 2 === 1 ? "left-0" : "right-0"
                  )}
                />
              ))}
            </span>
          );
        })}
      </div>
      <span className="min-w-[3rem] text-sm tabular-nums text-white/70" aria-live="polite">
        {(preview ?? value) ? `${preview ?? value}/10` : ""}
      </span>
    </div>
  );
}
