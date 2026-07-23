// Minimal service worker — enables "Add to Home Screen" / installability.
// Intentionally does not cache aggressively so you always get the latest
// version of the tracker; it just needs to exist and respond to fetch.
self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => { self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  // pass-through network fetch (no offline cache by design)
});
