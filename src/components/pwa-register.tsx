"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      // A worker registered by a production run on this same origin outlives
      // it, and would keep serving that run's cached /_next/static files in
      // place of the dev server's (dev file names aren't hashed).
      void removeServiceWorkers();
      return;
    }

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // An unavailable service worker must never break the app.
      });
    };

    if (document.readyState === "complete") register();
    else {
      window.addEventListener("load", register);
      return () => window.removeEventListener("load", register);
    }
  }, []);

  return null;
}

// What public/sw.js is allowed to keep. Anything else in one of our caches is a
// page stored by an older worker (cinetrack-v2 cached every navigation).
// cinetrack- caches are from before the app was renamed.
const OUR_CACHES = (name: string) => name.startsWith("sinetto-") || name.startsWith("cinetrack-");
const SHARED_PATHS = ["/offline", "/manifest.json"];
const SHARED_PREFIXES = ["/_next/static/", "/images/"];

/**
 * Removes any per-user pages from Cache Storage. Called on sign-out so the next
 * person on this device can't see them offline, even if an older worker is
 * still in control. Keeps the offline shell and static assets. Never throws.
 */
export async function clearCachedPages() {
  try {
    if (typeof caches === "undefined") return;
    const names = (await caches.keys()).filter(OUR_CACHES);
    await Promise.all(
      names.map(async (name) => {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        await Promise.all(
          requests
            .filter((request) => {
              const path = new URL(request.url).pathname;
              return !SHARED_PATHS.includes(path) && !SHARED_PREFIXES.some((p) => path.startsWith(p));
            })
            .map((request) => cache.delete(request))
        );
      })
    );
  } catch {
    // Best effort; sign-out must still go ahead.
  }
}

/** Everything to do on this device before signing out: per-user pages out of the cache. Never throws. */
export async function forgetDevice() {
  await clearCachedPages();
}

async function removeServiceWorkers() {
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    if (registrations.length === 0) return;
    await Promise.all(registrations.map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.filter(OUR_CACHES).map((k) => caches.delete(k)));
    // This page was already loaded through the old worker; load it again without.
    if (navigator.serviceWorker.controller) window.location.reload();
  } catch {
    // Best effort; dev tooling only.
  }
}
