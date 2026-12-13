/*
 * The staff app uses Workbox "GenerateSW" mode (see `pwa.workboxMode` in quasar.config.js), so
 * Quasar generates the service worker from the build output and this file is not packaged.
 *
 * Do not switch to "InjectManifest" with an offline-write queue: authenticated API responses and
 * requests carrying the bearer token must never be cached or replayed from here. The app keeps its
 * own explicit read cache (IndexedDB + localStorage); the service worker only precaches the app
 * shell and immutable hashed assets.
 *
 * The customer portal (src/main/appui) has its own InjectManifest worker under /app/.
 */
