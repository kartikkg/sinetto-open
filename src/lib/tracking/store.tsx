"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { toast } from "@/components/ui/toaster";
import { inOrder } from "@/lib/in-order";

export type MediaKind = "movie" | "tv";

/** Stable identity for a tracked title, e.g. "tv:136311". */
export function mediaKey(kind: MediaKind, id: number | string) {
  return `${kind}:${id}`;
}

/** Stable identity for an episode within a show, e.g. "1:8". */
export function episodeKey(season: number, episode: number) {
  return `${season}:${episode}`;
}

interface TrackingState {
  watchlist: string[];
  watchedMovies: string[];
  /** mediaKey -> episodeKey[] */
  episodes: Record<string, string[]>;
  /** mediaKey -> total episode count, from the stored show record */
  totals: Record<string, number>;
}

const EMPTY: TrackingState = { watchlist: [], watchedMovies: [], episodes: {}, totals: {} };
const STORAGE_KEY = "sinetto:tracking:v1";
/** Where the same data lived before the app was renamed from CineTrack; moved over on first read. */
const LEGACY_STORAGE_KEY = "cinetrack:tracking:v1";

interface TrackingApi {
  /** False until localStorage has been read, so SSR and first paint agree. */
  ready: boolean;
  inWatchlist: (kind: MediaKind, id: number) => boolean;
  toggleWatchlist: (kind: MediaKind, id: number) => boolean;
  isMovieWatched: (id: number) => boolean;
  toggleMovieWatched: (id: number) => boolean;
  watchedEpisodes: (showId: number) => Set<string>;
  /** Watched/total for a show; total is 0 when the show isn't stored yet. */
  showProgress: (showId: number) => { watched: number; total: number; percent: number };
  isEpisodeWatched: (showId: number, season: number, episode: number) => boolean;
  setEpisodeWatched: (
    showId: number,
    season: number,
    episode: number,
    watched: boolean
  ) => void;
  /** Marks every episode in `upTo` order through the target as watched. */
  markThrough: (showId: number, ordered: Array<{ season: number; episode: number }>) => void;
  setSeasonWatched: (
    showId: number,
    episodes: Array<{ season: number; episode: number }>,
    watched: boolean
  ) => void;
  watchlistKeys: string[];
  watchedMovieIds: number[];
  trackedShowIds: number[];
  clearAll: () => void;
  /** Reloads an account's tracking from the server, after a change made there (completing a show marks its episodes). */
  resync: () => void;
}

const TrackingContext = createContext<TrackingApi | null>(null);

/** Guest tracking saved under the old name, moved to the new key. Still readable if the move fails. */
function takeLegacy(): string | null {
  const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
  if (legacy === null) return null;
  try {
    localStorage.setItem(STORAGE_KEY, legacy);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Storage full or blocked: keep using the old copy rather than lose it.
  }
  return legacy;
}

function forget() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(LEGACY_STORAGE_KEY);
}

function read(): TrackingState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? takeLegacy();
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<TrackingState>;
    return {
      watchlist: parsed.watchlist ?? [],
      watchedMovies: parsed.watchedMovies ?? [],
      episodes: parsed.episodes ?? {},
      totals: parsed.totals ?? {},
    };
  } catch {
    return EMPTY;
  }
}

/**
 * Moves signed-out tracking on this device into the account that just signed
 * in, then clears it from the device, so it can't be added to a different
 * account signed in here later. Resolves to the number of titles added (0 if
 * there was nothing), and leaves the device data in place if the import fails,
 * to try again on the next load.
 */
async function importDeviceTracking(): Promise<number> {
  const local = read();
  const episodes = Object.fromEntries(Object.entries(local.episodes).filter(([, list]) => list.length > 0));
  const titles = new Set([...local.watchlist, ...local.watchedMovies, ...Object.keys(episodes)]).size;
  if (titles === 0) return 0;

  try {
    const res = await fetch("/api/user/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ watchlist: local.watchlist, watchedMovies: local.watchedMovies, episodes }),
    });
    // Malformed device data will never import; anything else is worth retrying.
    if (res.status === 400) forget();
    if (!res.ok) return 0;
    const { skipped = 0 } = (await res.json()) as { skipped?: number };
    forget();
    return Math.max(0, titles - skipped);
  } catch {
    return 0;
  }
}

type Write = (url: string, method: "POST" | "DELETE", body?: unknown) => void;

/** A change to tracking: how it alters the state, and its write to the server (for an account). */
type Change = { apply: (s: TrackingState) => TrackingState; send: () => void; sent: boolean };

/** Saves a guest's tracking on this device. */
function save(next: TrackingState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or a full quota must not break tracking in-session.
  }
}

function readServerState(data: Partial<TrackingState>): TrackingState {
  return {
    watchlist: data.watchlist ?? [],
    watchedMovies: data.watchedMovies ?? [],
    episodes: data.episodes ?? {},
    totals: data.totals ?? {},
  };
}

export function TrackingProvider({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  const signedIn = status === "authenticated";

  const [state, setStateValue] = useState<TrackingState>(EMPTY);
  const [ready, setReady] = useState(false);

  // Actions read the latest state from here rather than from the render they
  // were created in, so two quick actions (or an Undo straight after a change)
  // build on each other instead of the second overwriting the first.
  const stateRef = useRef(state);
  const setState = useCallback((next: TrackingState) => {
    stateRef.current = next;
    setStateValue(next);
  }, []);

  // Changes made before tracking has loaded. Right after a page loads it isn't
  // known yet whether anyone is signed in, and a signed-in person's tracking
  // is still on its way from the server. Such a change is shown at once, kept
  // here, and applied again on top of whatever loads: the device's data for a
  // guest (instead of overwriting it), the server's for an account (whose
  // write goes out as soon as the account is known). Changes set a value
  // rather than toggle it, so applying one again is harmless.
  const loadedRef = useRef(false);
  const pendingRef = useRef<Change[]>([]);
  const takePending = () => {
    const pending = pendingRef.current;
    pendingRef.current = [];
    return pending;
  };

  // Signed in: the database is the source of truth. Signed out: this device is.
  useEffect(() => {
    if (status === "loading") return;

    let cancelled = false;
    loadedRef.current = false;

    if (status === "authenticated") {
      importDeviceTracking()
        .then((imported) =>
          fetch("/api/user/tracking")
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
            .then((data: Partial<TrackingState>) => {
              if (cancelled) return;
              const pending = takePending();
              for (const change of pending) if (!change.sent) change.send();
              setState(pending.reduce((next, change) => change.apply(next), readServerState(data)));
              loadedRef.current = true;
              setReady(true);
              if (imported) {
                toast({
                  title: "Added what you tracked on this device",
                  description: `${imported} ${imported === 1 ? "title is" : "titles are"} now saved to your account.`,
                });
              }
            })
        )
        .catch(() => {
          if (cancelled) return;
          const pending = takePending();
          for (const change of pending) if (!change.sent) change.send();
          setState(pending.reduce((next, change) => change.apply(next), read()));
          loadedRef.current = true;
          setReady(true);
        });
    } else {
      const pending = takePending();
      const next = pending.reduce((s, change) => change.apply(s), read());
      setState(next);
      if (pending.length) save(next);
      loadedRef.current = true;
      setReady(true);
    }

    return () => {
      cancelled = true;
    };
  }, [status, setState]);

  /**
   * Write-through for signed-in users. The UI updates optimistically; if the
   * server rejects the write or the network drops it, the user is told and the
   * local state is replaced with the server's, so the screen never keeps
   * showing a change that wasn't saved.
   */
  const write = useCallback<Write>((url, method, body) => {
    // In order per URL, so quick taps (on, off, on) end where the last one left it.
    inOrder(url, () =>
      fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
    )
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
      })
      .catch(() => {
        toast({
          title: "Couldn't save that change",
          description: "Check your connection — your list has been refreshed from the server.",
          variant: "destructive",
        });
        fetch("/api/user/tracking")
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
          .then((data: Partial<TrackingState>) => setState(readServerState(data)))
          .catch(() => {
            // Still offline: keep the local state; the next page load resyncs.
          });
      });
  }, [setState]);

  /**
   * Makes a change: on screen now; to the server for an account, or to this
   * device for a guest. Before tracking has loaded, it's also kept to apply
   * again afterwards (see pendingRef).
   */
  const change = useCallback(
    (apply: (s: TrackingState) => TrackingState, send: () => void) => {
      if (signedIn) send();
      if (!loadedRef.current) pendingRef.current.push({ apply, send, sent: signedIn });
      const next = apply(stateRef.current);
      setState(next);
      if (!signedIn && loadedRef.current) save(next);
    },
    [signedIn, setState]
  );

  const resync = useCallback(() => {
    if (!signedIn) return;
    fetch("/api/user/tracking")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: Partial<TrackingState>) => setState(readServerState(data)))
      .catch(() => {
        // Offline: the next page load resyncs.
      });
  }, [signedIn, setState]);

  const api = useMemo<TrackingApi>(() => {
    const setIn = (list: string[], key: string, present: boolean) =>
      present ? (list.includes(key) ? list : [...list, key]) : list.filter((k) => k !== key);
    const withEpisodes = (showKey: string, update: (current: Set<string>) => void) => (s: TrackingState) => {
      const current = new Set(s.episodes[showKey] ?? []);
      update(current);
      return { ...s, episodes: { ...s.episodes, [showKey]: [...current] } };
    };

    return {
      ready,

      inWatchlist: (kind, id) => state.watchlist.includes(mediaKey(kind, id)),

      toggleWatchlist: (kind, id) => {
        const key = mediaKey(kind, id);
        const added = !stateRef.current.watchlist.includes(key);
        change(
          (s) => ({ ...s, watchlist: setIn(s.watchlist, key, added) }),
          () => write(`/api/user/${kind === "movie" ? "movie" : "show"}/${id}/watchlist`, added ? "POST" : "DELETE")
        );
        return added;
      },

      isMovieWatched: (id) => state.watchedMovies.includes(mediaKey("movie", id)),

      toggleMovieWatched: (id) => {
        const key = mediaKey("movie", id);
        const added = !stateRef.current.watchedMovies.includes(key);
        change(
          (s) => ({ ...s, watchedMovies: setIn(s.watchedMovies, key, added) }),
          // Un-watching clears the status rather than inventing one.
          () => write(`/api/user/movie/${id}/status`, "POST", { status: added ? "COMPLETED" : null })
        );
        return added;
      },

      watchedEpisodes: (showId) => new Set(state.episodes[mediaKey("tv", showId)] ?? []),

      showProgress: (showId) => {
        const key = mediaKey("tv", showId);
        // TMDB's totals leave out specials (season 0), so they don't count here either.
        const watched = (state.episodes[key] ?? []).filter((k) => !k.startsWith("0:")).length;
        const total = state.totals[key] ?? 0;
        return { watched, total, percent: total > 0 ? Math.min(100, Math.round((watched / total) * 100)) : 0 };
      },

      isEpisodeWatched: (showId, season, episode) =>
        (state.episodes[mediaKey("tv", showId)] ?? []).includes(episodeKey(season, episode)),

      setEpisodeWatched: (showId, season, episode, watched) => {
        const key = episodeKey(season, episode);
        change(
          withEpisodes(mediaKey("tv", showId), (current) => (watched ? current.add(key) : current.delete(key))),
          () => write(`/api/user/show/${showId}/season/${season}/episode/${episode}`, "POST", { watched })
        );
      },

      markThrough: (showId, ordered) => {
        change(
          withEpisodes(mediaKey("tv", showId), (current) => {
            for (const e of ordered) current.add(episodeKey(e.season, e.episode));
          }),
          () => write("/api/user/tracking/episodes", "POST", { showId: String(showId), watched: true, episodes: ordered })
        );
      },

      setSeasonWatched: (showId, episodes, watched) => {
        change(
          withEpisodes(mediaKey("tv", showId), (current) => {
            for (const e of episodes) {
              const key = episodeKey(e.season, e.episode);
              if (watched) current.add(key);
              else current.delete(key);
            }
          }),
          () => write("/api/user/tracking/episodes", "POST", { showId: String(showId), watched, episodes })
        );
      },

      watchlistKeys: state.watchlist,
      watchedMovieIds: state.watchedMovies.map((k) => Number(k.split(":")[1])),
      trackedShowIds: Object.entries(state.episodes)
        .filter(([, eps]) => eps.length > 0)
        .map(([k]) => Number(k.split(":")[1])),

      // Only offered to guests (it clears this device's tracking).
      clearAll: () => change(() => EMPTY, () => {}),
      resync,
    };
  }, [state, ready, change, write, resync]);

  return <TrackingContext.Provider value={api}>{children}</TrackingContext.Provider>;
}

export function useTracking(): TrackingApi {
  const ctx = useContext(TrackingContext);
  if (!ctx) throw new Error("useTracking must be used inside <TrackingProvider>");
  return ctx;
}
