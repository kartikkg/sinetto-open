"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AmbientGlow } from "@/components/ambient/ambient-light";

/**
 * The site's ambient light: one layer, fixed behind every page (it lives in
 * the root layout). A page lights it with its own artwork through
 * <SetAmbient>; on desktop, hovering or focusing a card relights it in that
 * title's colours until the next page. With no artwork it shows a slow,
 * faint aurora. Changes fade over from the previous light, so moving between
 * pages feels continuous.
 */

interface AmbientApi {
  setPage: (src: string | null) => void;
  clearPage: (src: string | null) => void;
  setHover: (src: string | null) => void;
}

const AmbientContext = createContext<AmbientApi | null>(null);

export function AmbientProvider({ children }: { children: React.ReactNode }) {
  const [page, setPageSrc] = useState<string | null>(null);
  const [hover, setHoverSrc] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pathname = usePathname();

  // A hover's light belongs to the page it happened on.
  useEffect(() => {
    window.clearTimeout(timer.current);
    setHoverSrc(null);
  }, [pathname]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const setPage = useCallback((src: string | null) => setPageSrc(src), []);
  // Only the page that set the light takes it away again: on navigation the
  // next page may already have set its own.
  const clearPage = useCallback((src: string | null) => setPageSrc((current) => (current === src ? null : current)), []);
  // A short wait, so sweeping the mouse across a row doesn't flash every card's colours.
  const setHover = useCallback((src: string | null) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setHoverSrc(src), 140);
  }, []);

  const api = useRef<AmbientApi>({ setPage, clearPage, setHover }).current;

  return (
    <AmbientContext.Provider value={api}>
      <AmbientStage src={hover ?? page} />
      {children}
    </AmbientContext.Provider>
  );
}

/** Relights the page for a hovered card (null: back to the page's own light). Null outside the provider. */
export function useAmbient(): ((src: string | null) => void) | null {
  return useContext(AmbientContext)?.setHover ?? null;
}

/** Lights the whole page with this artwork while the page is shown. Renders nothing. */
export function SetAmbient({ src }: { src: string | null }) {
  const api = useContext(AmbientContext);
  useEffect(() => {
    if (!api || !src) return;
    api.setPage(src);
    return () => api.clearPage(src);
  }, [api, src]);
  return null;
}

/**
 * The light itself: the aurora always underneath (dimmed while there's
 * artwork), and the artwork's light blended over it so it only ever adds
 * colour. Muted artwork still leaves a soft glow; vivid artwork takes over.
 * Each new artwork fades in over the last; only the two newest are kept,
 * since the one below is fully covered once the new one is in.
 */
function AmbientStage({ src }: { src: string | null }) {
  const [layers, setLayers] = useState<Array<{ src: string; id: number }>>(src ? [{ src, id: 0 }] : []);

  useEffect(() => {
    if (!src) return;
    setLayers((current) => {
      const last = current.at(-1);
      if (last?.src === src) return current;
      return [...current.slice(-1), { src, id: (last?.id ?? 0) + 1 }];
    });
  }, [src]);

  return (
    <div aria-hidden className="ambient-stage pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className={src ? "ambient-aurora ambient-aurora--dim" : "ambient-aurora"} />
      {/* Faded out, not removed, when a page has no artwork: so the change is smooth. */}
      <div className={src ? "ambient-art" : "ambient-art ambient-art--off"}>
        {layers.map((layer) => (
          <AmbientGlow key={layer.id} src={layer.src} className="ambient-fade-in" />
        ))}
      </div>
    </div>
  );
}
