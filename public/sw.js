/* AstroScope Navi Service Worker: Instant Local App-Shell & Font/Icon Cache */
const SHELL_CACHE = 'astroscope-shell-v1'
const ASSET_CACHE = 'astroscope-assets-v1'

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(['/', '/index.html', '/favicon.svg']).catch(() => {})),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('astroscope-') && k !== SHELL_CACHE && k !== ASSET_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)

  // Never cache dynamic sync / suggest / health APIs or downloadable extension zips
  if (
    url.pathname === '/api/sync' ||
    url.pathname === '/api/suggest' ||
    url.pathname === '/api/health' ||
    url.pathname === '/api/sites' ||
    url.pathname.startsWith('/downloads/')
  ) {
    return
  }

  // Cache-First for immutable cloud fonts, cached favicons & Iconify SVGs
  if (
    url.pathname.startsWith('/api/fonts/') ||
    url.pathname === '/api/favicon' ||
    url.hostname === 'api.iconify.design' ||
    url.hostname === 'api.simplesvg.com' ||
    url.hostname === 'api.unisvg.com'
  ) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(req)
        if (cached) return cached
        try {
          const fresh = await fetch(req)
          if (fresh.ok) cache.put(req, fresh.clone())
          return fresh
        } catch {
          return cached || Response.error()
        }
      }),
    )
    return
  }

  // Stale-While-Revalidate for same-origin app shell & hashed static assets
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req)
        const networkPromise = fetch(req)
          .then((fresh) => {
            if (fresh.ok) cache.put(req, fresh.clone())
            return fresh
          })
          .catch(() => cached)
        return cached || networkPromise
      }),
    )
  }
})
