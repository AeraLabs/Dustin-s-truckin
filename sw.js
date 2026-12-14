const CACHE = "dustins-trucking-v41";
const CORE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./styles.css?v=14",
  "./trip.js?v=1",
  "./app.js?v=30",
  "./atlas.js?v=1",
  "./planner.js?v=1",
  "./map-first.js?v=8",
  "./road-ease.js?v=3",
  "./road-focus.js?v=8",
  "./theme.js?v=2",
  "./road-decision.js?v=7",
  "./traffic-sources.js?v=2",
  "./experiments/copilot/loader.js?v=2",
  "./dashboard.js?v=1",
  "./vendor/leaflet/images/layers-2x.png",
  "./vendor/leaflet/images/layers.png",
  "./vendor/leaflet/images/marker-icon-2x.png",
  "./vendor/leaflet/images/marker-icon.png",
  "./vendor/leaflet/images/marker-shadow.png",
  "./vendor/leaflet/leaflet.css",
  "./vendor/leaflet/leaflet.js",
  "./data/state-sources.json",
  "./data/parking-inventory.json",
  "./data/highways.json",
  "./data/places.json",
  "./data/terrain.json",
  "./data/states.json",
  "./experiments/copilot/panel.js",
  "./experiments/copilot/commands.js",
  "./experiments/copilot/style.css",
  "./experiments/copilot/worker.js",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("dustins-trucking-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  const isCore = CORE.some((path) => new URL(path, self.registration.scope).href === url.href);
  const shell =
    request.mode === "navigate" &&
    ["./", "./index.html"].some((path) => new URL(path, self.registration.scope).pathname === url.pathname);
  if (!isCore && !shell) return;
  // App files are versioned with the worker: no network wait on repeat opens.
  // API data and map tiles keep their own freshness and provider caching rules.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      if (request.mode === "navigate") {
        const shell = await cache.match(new URL("./index.html", self.registration.scope));
        if (shell) return shell;
      }
      return fetch(request);
    })(),
  );
});
