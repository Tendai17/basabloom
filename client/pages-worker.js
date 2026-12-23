const version = "basabloom-pages-CACHE_VERSION";
const resources = PRECACHE_FILES.map(
  (file) => new URL(file, self.registration.scope).href,
);
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      await cache.addAll(
        resources.map((url) => new Request(url, { cache: "reload" })),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("basabloom-pages-") && key !== version)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  url.search = url.hash = "";
  if (event.request.mode === "navigate") {
    url.pathname = url.pathname.replace(/index[.]html$/, "");
    if (!url.pathname.endsWith("/")) url.pathname += "/";
  }
  if (event.request.method !== "GET" || !resources.includes(url.href)) return;
  event.respondWith(
    caches
      .open(version)
      .then(
        async (cache) => (await cache.match(url.href)) || fetch(event.request),
      ),
  );
});
