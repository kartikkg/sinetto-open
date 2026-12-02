// Minimal service worker: enough to make Sinetto installable and to show an
// offline screen. Pages always come from the network and are never stored —
// they are rendered per user, and a cached copy would outlive sign-out on a
// shared device. Only the offline shell and immutable (content-hashed) assets
// are served from cache.
//
// Bump CACHE whenever what gets cached changes: activate deletes every other
// cache, including the cinetrack-* ones from before the rename. (cinetrack-v2
// stored every page visited.)
const CACHE = "sinetto-v1";
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll([OFFLINE_URL, "/manifest.json"]))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  // Never cache auth or API traffic — it is per-user and changes constantly.
  const path = new URL(request.url).pathname;
  if (path.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL).then((offline) => offline ?? Response.error())
      )
    );
    return;
  }

  if (path.startsWith("/_next/static/") || path.startsWith("/images/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            // Production build assets are marked immutable. Other /_next/static
            // files (a dev server's unhashed chunks) change under the same URL.
            const immutable = /immutable/.test(response.headers.get("cache-control") ?? "");
            if (response.ok && (immutable || path.startsWith("/images/"))) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
  }
});
