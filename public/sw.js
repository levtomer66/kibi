// Lets the app open without a connection.
// Keeps the page and the files it is built from. Never keeps times, trips or
// positions: old ones would mislead, so requests to /api are left alone.
const CACHE = "kibi-app-1";
const FIXED = ["/", "/manifest.webmanifest", "/maplibre-worker.mjs", "/icon-192.png"];
const MOST_FILES = 90;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FIXED)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith("kibi-app-") && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

const isBuildFile = (url) => url.origin === location.origin && url.pathname.startsWith("/_next/static/");

/** Build files have a new name whenever they change, so a kept copy is always right. */
async function buildFile(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const fresh = await fetch(request);
  if (fresh.ok) await cache.put(request, fresh.clone());
  return fresh;
}

/** The newest version if the network answers in time, otherwise the kept one. */
async function newest(request, key) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(key);
  const fresh = fetch(request).then(async (r) => { if (r.ok) await cache.put(key, r.clone()); return r; });
  if (!kept) return fresh;
  fresh.catch(() => {});
  return Promise.race([fresh.catch(() => kept), new Promise((done) => setTimeout(() => done(kept), 4000))]);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (isBuildFile(url)) e.respondWith(buildFile(e.request));
  else if (FIXED.includes(url.pathname)) e.respondWith(newest(e.request, url.pathname));
});

// "Time to leave". The signal is empty: the text was kept on this phone when the rider set the reminder.
self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    let r = null;
    try { r = await (await (await caches.open("kibi-reminder")).match("/reminder"))?.json(); } catch {}
    // A phone may take the permission away if a signal shows nothing, so always show something.
    const minutes = r ? Math.round((r.leave - Date.now()) / 60000) : 0;
    const title = !r ? "הגיע הזמן לצאת" : minutes > 1 ? `יוצאים בעוד ${minutes} דקות` : "יוצאים עכשיו";
    await self.registration.showNotification(title, { body: r?.body ?? "", lang: "he", dir: "rtl", icon: "/icon-192.png", tag: "leave", requireInteraction: true, vibrate: [300, 150, 300] });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window" }))[0];
    return open ? open.focus() : self.clients.openWindow("/");
  })());
});

self.addEventListener("message", (e) => {
  if (!Array.isArray(e.data?.keep)) return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const name of e.data.keep) if (isBuildFile(new URL(name)) && !(await cache.match(name))) await cache.add(name).catch(() => {});
    // Files of old versions pile up. The oldest come first.
    const files = (await cache.keys()).filter((r) => isBuildFile(new URL(r.url)));
    for (const old of files.slice(0, Math.max(0, files.length - MOST_FILES))) await cache.delete(old);
  })());
});
