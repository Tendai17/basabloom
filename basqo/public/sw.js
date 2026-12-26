const version = "basqo-2";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open(version).then((c) => c.addAll(["/offline.html", "/192.png"])),
  ),
);
self.addEventListener("message", (e) => {
  if (e.data === "activate") self.skipWaiting();
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("basqo-") && k !== version)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== location.origin ||
    u.pathname.startsWith("/api") ||
    e.request.method !== "GET"
  )
    return;
  if (e.request.mode === "navigate")
    e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
  else if (u.pathname.startsWith("/assets/") || u.pathname === "/192.png")
    e.respondWith(
      caches.open(version).then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) await c.put(e.request, res.clone());
        return res;
      }),
    );
});
