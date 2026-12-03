const CACHE = "ai-dm-rpg-shell-v0.3.0";
const CORE = [
  "/", "/index.html", "/styles.css", "/app.js", "/manifest.webmanifest", "/assets/lantern.svg",
  "/packages/core/src/dice.mjs", "/packages/core/src/stage28-spell-catalogue.mjs", "/packages/core/src/magic.mjs", "/packages/core/src/magic-engine.mjs", "/packages/core/src/campaign-state.mjs",
  "/packages/core/src/campaign-reducer.mjs", "/packages/core/src/resource-engine.mjs", "/packages/core/src/crafting-engine.mjs", "/packages/core/src/social-engine.mjs", "/packages/core/src/command-service.mjs",
  "/packages/core/src/progression.mjs", "/packages/core/src/campaign-specification.mjs", "/packages/core/src/world-validation.mjs", "/packages/core/src/procedural-world.mjs", "/packages/ai-director/src/director-contract.mjs", "/packages/ai-director/src/local-director.mjs", "/packages/abilities/src/ability-engine.mjs",
  "/packages/persistence/src/persistence-core.mjs", "/packages/persistence/src/indexeddb-campaign-store.mjs",
  "/packages/persistence/src/campaign-ability-service.mjs", "/packages/persistence/src/ability-engine.mjs",
];
self.addEventListener("install", event => event.waitUntil(
  caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting())
));
self.addEventListener("activate", event => event.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim())
));
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok && (url.pathname.endsWith(".mjs") || url.pathname.endsWith(".js") || url.pathname.endsWith(".json"))) {
        const cache = await caches.open(CACHE);
        await cache.put(event.request, response.clone());
      }
      return response;
    } catch {
      if (event.request.mode === "navigate") {
        const shell = await caches.match("/index.html");
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});
