/* APEX OVERDRIVE â€” service worker (mode hors ligne complet)
 * - Au premier lancement, l'application tÃ©lÃ©charge TOUTES les donnÃ©es (voir assets.json) dans ce cache.
 * - Ensuite le jeu dÃ©marre et tourne sans aucune connexion.
 * - navigation : rÃ©seau d'abord (avec dÃ©lai court) puis cache ; une rÃ©ponse en erreur n'Ã©crase jamais le cache.
 * - ressources : cache d'abord. Les lectures audio (en-tÃªte Range) sont servies en 206 depuis le cache.
 * Pour forcer une mise Ã  jour chez tous les joueurs, changez VERSION (ici ET dans src/offline.ts + scripts/gen-assets.mjs). */
const VERSION = "apex-v1.23.4";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function rangeResponse(req, cached) {
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.get("range") || "");
  if (!m) return cached;
  const buf = await cached.arrayBuffer();
  const start = Number(m[1]);
  const end = m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": cached.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        try {
          const res = await Promise.race([
            fetch(req),
            new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000)),
          ]);
          if (res && res.ok) cache.put("./index.html", res.clone());
          else if (res && !res.ok) return (await cache.match("./index.html")) || res;
          return res;
        } catch {
          const fallback = (await cache.match("./index.html")) || Response.error();
          /* le rÃ©seau est lent : on sert le cache tout en le rafraÃ®chissant en arriÃ¨re-plan */
          fetch(req).then((res) => { if (res && res.ok) cache.put("./index.html", res.clone()); }).catch(() => {});
          return fallback;
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(VERSION);
      const cached = await cache.match(req, { ignoreVary: true, ignoreSearch: false });
      if (cached) return req.headers.has("range") ? rangeResponse(req, cached) : cached;
      try {
        const res = await fetch(req);
        if (res && res.ok && res.status === 200 && !req.headers.has("range")) cache.put(req, res.clone());
        return res;
      } catch {
        return Response.error();
      }
    })()
  );
});
