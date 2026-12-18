// Service worker for the installed app. vite.config.ts fills in the version
// and the file list at build time and writes the result to dist/sw.js.
const VERSION = '__VERSION__'
const FILES = __FILES__
const CACHE = `hdbp-${VERSION}`

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  // Keep the previous version too, so a copy still open on it can load its lazy chunks.
  e.waitUntil(
    caches
      .keys()
      .then((keys) => keys.filter((k) => k.startsWith('hdbp-') && k !== CACHE))
      .then((old) => Promise.all(old.slice(0, -1).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return
  if (url.pathname.endsWith('/version.json')) return // always ask the network

  if (req.mode === 'navigate') {
    // Newest page when online, cached page when offline or on a very slow line.
    e.respondWith(
      Promise.race([fetch(req), timeout(4000)])
        .then((res) => {
          const copy = res.clone()
          if (res.ok) caches.open(CACHE).then((c) => c.put('./', copy))
          return res
        })
        .catch(() => caches.match('./', { ignoreVary: true }).then((r) => r || fetch(req))),
    )
    return
  }

  // Built files have hashed names, so a cached copy is always right.
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})
