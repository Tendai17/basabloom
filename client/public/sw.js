const cache = "bloom-BUILD_ID";
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(cache);
      const page = await fetch("/", { cache: "reload" });
      if (!page.ok) throw Error("App shell unavailable");
      await c.put("/", page.clone());

      await c.addAll([
        ...BUILD_ASSETS,
        "/studio.webp",
        "/flower.svg",
        "/192.png",
        "/maskable.png",
        "/512.png",
        "/manifest.webmanifest",
      ]);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith("bloom-") && k !== cache) await caches.delete(k);
      await clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== location.origin ||
    e.request.method !== "GET" ||
    u.pathname.startsWith("/api/")
  )
    return;
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then((r) => (r.status >= 500 ? caches.match("/") : r))
        .catch(() => caches.match("/")),
    );
    return;
  }
  if (
    !/^\/(assets\/|studio.webp|flower.svg|192.png|512.png|maskable.png|manifest.webmanifest)/.test(
      u.pathname,
    )
  )
    return;
  e.respondWith(
    (async () => {
      const c = await caches.open(cache);
      let r = await c.match(e.request);
      if (r) return r;
      r = await fetch(e.request);
      if (r.ok) await c.put(e.request, r.clone());
      return r;
    })(),
  );
});
self.addEventListener("push", (e) =>
  e.waitUntil(
    self.registration.showNotification("BasaBloom", {
      body: "You have a new update. Open your inbox to view it.",
      icon: "/192.png",
      tag: e.data?.json().id,
      data: e.data?.json().id,
    }),
  ),
);
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/alerts#" + (e.notification.data || "")));
});
