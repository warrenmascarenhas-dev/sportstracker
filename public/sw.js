// Keeps tracking pages and app files available without signal. Network first.
const CACHE = "tracker-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  const isStatic = url.pathname.startsWith("/_next/static/");
  const isTracker = /^\/t\/[^/]+\/games\/[^/]+\/(goals|shots|faceoffs)$/.test(url.pathname);
  if (!isStatic && !(isTracker && request.mode === "navigate")) return;
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok && !res.redirected) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(request, { ignoreVary: true })) ?? Response.error()),
  );
});
