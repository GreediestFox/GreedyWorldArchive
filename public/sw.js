/*
 * Service worker for the installed app. It caches nothing, so the app always
 * loads the newest version of the site straight from the server. Its only job
 * is to show a small "no connection" page instead of the browser's error page
 * when the device is offline. Served with Cache-Control: no-cache (next.config.ts),
 * so a new version of this file is picked up on the next visit.
 */
const OFFLINE_HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Greedy World Archive</title><style>
html,body{margin:0;height:100%;background:#0a0506;color:#e9e2d4;font-family:Georgia,serif}
main{min-height:100%;display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box}
h1{font-size:1.3rem;letter-spacing:.14em;margin:0 0 12px}p{color:#a89f8f;margin:4px 0}
button{margin-top:20px;background:transparent;color:#e9e2d4;border:1px solid #b3162a;padding:8px 20px;font:inherit;letter-spacing:.1em;cursor:pointer}
button:hover{background:#b3162a}</style></head><body><main><div>
<h1>Greedy World Archive</h1><p>No connection. Check your internet and try again.</p>
<p lang="de">Keine Verbindung. Prüfe dein Internet und versuche es erneut.</p>
<button onclick="location.reload()">Try again · Erneut versuchen</button></div></main></body></html>`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  // Only page loads; everything else goes to the network untouched.
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
        return await fetch(event.request);
      } catch {
        return new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
    })(),
  );
});
