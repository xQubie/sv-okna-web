"use strict";

// Retirement update for the warehouse origin's former calculator worker.
// No fetch handler: warehouse requests always use ordinary network behavior.
const BASE = new URL("./", self.location.href);
const RETIRED_PREFIX = "svokna-calculator-public-shell:" + encodeURIComponent(BASE.pathname) + ":";

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // This exact legacy prefix contains public calculator snapshots only.
    // Other caches and all localStorage data belong to their existing apps.
    const retired = (await caches.keys()).filter(name => name.startsWith(RETIRED_PREFIX));
    await Promise.all(retired.map(name => caches.delete(name)));
    await self.clients.claim();
    await self.registration.unregister();
  })());
});
