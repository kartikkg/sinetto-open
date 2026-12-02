"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast, ToastAction } from "@/components/ui/toaster";
import { inOrder } from "@/lib/in-order";

export type TitleStatus = "WATCHLIST" | "WATCHING" | "COMPLETED" | "DROPPED" | "PAUSED" | null;

interface Snapshot {
  status: TitleStatus;
  isFavorite: boolean;
  /** Out of 10, in whole points (five stars with halves). */
  rating: number | null;
}

const EMPTY: Snapshot = { status: null, isFavorite: false, rating: null };

/**
 * The account-only parts of a title — favourite, rating and a status the
 * user chose (watching, on hold…). Watchlist and watched live in the tracking store, which also works
 * signed out; these need an account. Changes show immediately and are rolled
 * back, with a message, if the server doesn't accept them.
 */
export function useTitleStatus(kind: "movie" | "show", id: string) {
  const router = useRouter();
  const { status: session } = useSession();
  const signedIn = session === "authenticated";
  // Right after a page loads the session isn't known yet. A tap then must
  // neither be dropped nor ask a signed-in person to sign in: it's shown at
  // once and sent (or taken back, with the prompt) when the session arrives.
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const waiting = useRef<Array<(signedIn: boolean) => void>>([]);
  useEffect(() => {
    if (session === "loading") return;
    const resolve = waiting.current;
    waiting.current = [];
    for (const r of resolve) r(session === "authenticated");
  }, [session]);
  const whenSessionKnown = useCallback(
    () =>
      sessionRef.current === "loading"
        ? new Promise<boolean>((resolve) => waiting.current.push(resolve))
        : Promise.resolve(sessionRef.current === "authenticated"),
    []
  );

  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(snapshot);
  latest.current = snapshot;
  // Fields changed here before the saved state arrived. The load was asked for
  // before those changes, so its values for them are older and must not win.
  const changedBeforeLoad = useRef(new Set<keyof Snapshot>());
  const loadedFor = useRef("");

  useEffect(() => {
    if (!signedIn) return;
    // A new title starts afresh: earlier edits were to something else. (Not when
    // the session merely arrives: edits made while it loaded are for this title.)
    if (loadedFor.current !== `${kind}:${id}`) changedBeforeLoad.current = new Set();
    loadedFor.current = `${kind}:${id}`;
    let cancelled = false;
    fetch(`/api/user/${kind}/${id}/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Snapshot | null) => {
        if (cancelled || !data) return;
        const saved: Snapshot = { status: data.status, isFavorite: Boolean(data.isFavorite), rating: data.rating ?? null };
        setSnapshot((s) => {
          const merged = { ...saved };
          for (const key of changedBeforeLoad.current) Object.assign(merged, { [key]: s[key] });
          return merged;
        });
        setLoaded(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [signedIn, kind, id]);

  const askToSignIn = useCallback(
    (what: string) => {
      toast({
        title: `Sign in to ${what}`,
        description: "Your watchlist and watched titles work without an account.",
        action: (
          <ToastAction altText="Sign in" onClick={() => router.push("/auth/signin")}>
            Sign in
          </ToastAction>
        ),
      });
    },
    [router]
  );

  /**
   * Applies `change` now; if the request fails, puts back just those fields
   * (unless something newer has replaced them), so a failed rating doesn't
   * also undo a favourite made meanwhile.
   */
  /**
   * `url` is also the queue: changes to one thing reach the server in the
   * order they were made. `what` is for the sign-in prompt, if it turns out
   * nobody is signed in.
   */
  const commit = useCallback(async (change: Partial<Snapshot>, url: string, request: () => Promise<Response>, what: string) => {
    const keys = Object.keys(change) as Array<keyof Snapshot>;
    for (const k of keys) changedBeforeLoad.current.add(k);
    const previous = Object.fromEntries(keys.map((k) => [k, latest.current[k]])) as Partial<Snapshot>;
    setSnapshot((s) => ({ ...s, ...change }));
    const putBack = () =>
      setSnapshot((s) => {
        const untouched = keys.every((k) => s[k] === change[k]);
        return untouched ? { ...s, ...previous } : s;
      });
    if (!(await whenSessionKnown())) {
      putBack();
      askToSignIn(what);
      return false;
    }
    try {
      const res = await inOrder(url, request);
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      putBack();
      toast({ title: "Couldn't save that change", description: "Check your connection and try again.", variant: "destructive" });
      return false;
    }
    return true;
  }, [whenSessionKnown, askToSignIn]);

  const toggleFavorite = useCallback(() => {
    if (session === "unauthenticated") {
      askToSignIn("save favourites");
      return null;
    }
    const isFavorite = !latest.current.isFavorite;
    const url = `/api/user/${kind}/${id}/favorite`;
    void commit({ isFavorite }, url, () => fetch(url, { method: isFavorite ? "POST" : "DELETE" }), "save favourites");
    return isFavorite;
  }, [session, askToSignIn, commit, kind, id]);

  const setStatus = useCallback(
    /** `onSaved` runs once the server has the change (a show's "Completed" marks episodes there). */
    (next: TitleStatus, onSaved?: () => void) => {
      const what = kind === "movie" ? "put films on hold" : "track shows by status";
      if (session === "unauthenticated") {
        askToSignIn(what);
        return false;
      }
      const url = `/api/user/${kind}/${id}/status`;
      void commit(
        { status: next },
        url,
        () =>
          fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: next }),
          }),
        what
      ).then((saved) => {
        if (saved) onSaved?.();
      });
      return true;
    },
    [session, askToSignIn, commit, kind, id]
  );

  /** Sets (1–10) or clears (null) the user's rating. False when signed out. */
  const setRating = useCallback(
    (value: number | null) => {
      const what = kind === "movie" ? "rate films" : "rate shows";
      if (session === "unauthenticated") {
        askToSignIn(what);
        return false;
      }
      const url = `/api/user/${kind}/${id}/rating`;
      void commit(
        { rating: value },
        url,
        () =>
          fetch(url, {
            method: value === null ? "DELETE" : "POST",
            headers: { "Content-Type": "application/json" },
            body: value === null ? undefined : JSON.stringify({ value }),
          }),
        what
      );
      return true;
    },
    [session, askToSignIn, commit, kind, id]
  );

  /**
   * Records a status the server has already set by other means, without a
   * request: marking a film watched replaces "on hold" with "completed".
   */
  const statusChangedElsewhere = useCallback((next: TitleStatus) => {
    changedBeforeLoad.current.add("status");
    setSnapshot((s) => ({ ...s, status: next }));
  }, []);

  return { ...snapshot, loaded, toggleFavorite, setStatus, setRating, statusChangedElsewhere };
}
