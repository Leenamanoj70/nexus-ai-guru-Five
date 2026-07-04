/**
 * Minimal service worker — exists primarily to satisfy PWA installability
 * criteria (Chrome requires a registered service worker with a fetch
 * handler before it will offer "Add to Home Screen" / enable Share Target).
 *
 * Deliberately network-first / pass-through for everything: this app's
 * real offline capability comes from the Gemma model cached via wllama
 * (lib/offline-ai.ts) and the student session in localStorage — not from
 * aggressively caching API responses here, which would risk serving stale
 * lesson data. Static shell assets get a light cache-first treatment.
 */
const SHELL_CACHE = "gg-shell-v1";
const SHELL_ASSETS = ["/", "/dashboard", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Never intercept API calls, POSTs (including the share-target POST), or
  // cross-origin requests — only light-touch caching for same-origin GETs.
  if (request.method !== "GET" || !request.url.startsWith(self.location.origin)) return;
  if (request.url.includes("/api/")) return;

  event.respondWith(
    fetch(request)
      .then((res) => {
        const clone = res.clone();
        caches.open(SHELL_CACHE).then((cache) => cache.put(request, clone)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(request).then((cached) => cached || Response.error())),
  );
});
