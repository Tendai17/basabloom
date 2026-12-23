const version = "basabloom-pages-7edeaaa903be621f";
const resources = ["./","services/","brief/","sell/","quote/","workspace/","view/","guide/","site/192.png","site/512.png","site/OFL.txt","site/assets/dm-450-FFFJy7Sc.ttf","site/assets/dm-750-DEjG4sWz.ttf","site/assets/dm-sans-latin-wght-normal-Xz1IZZA0.woff2","site/assets/documents-C2QzzVPW.js","site/assets/index-BpywW1Yn.css","site/assets/index-Cz6aij82.js","site/assets/manrope-latin-wght-normal-B6Sd7_ZV.woff2","site/flower.svg","site/manifest.webmanifest","site/maskable.png","site/studio.webp"].map(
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
