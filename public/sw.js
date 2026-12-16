// 下一趟 · Offline-First Service Worker
// Caches are intentionally separated from practice logs (which stay in localStorage).
// BUILD_ID is stamped during `vite build` so every new release triggers an automatic SW update.
// Dynamic lesson JSON packs, catalog.json, and shell-manifest.json are managed directly by
// src/engine/offline.ts so unsaved lessons are never silently cached.

const BUILD_ID = '__BUILD_ID__'
const SHELL_CACHE = 'xiayitang-shell-v3'
const LESSON_CACHE = 'xiayitang-lessons-v2'
const KNOWN_CACHES = new Set([SHELL_CACHE, LESSON_CACHE])
const NAV_TIMEOUT_MS = 2000

async function fetchWithTimeout(request, timeoutMs, init) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(request, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const res = await fetch(`./shell-manifest.json?v=${encodeURIComponent(BUILD_ID)}`, {
          cache: 'no-store',
        })
        if (res.ok) {
          const manifest = await res.json()
          const cache = await caches.open(SHELL_CACHE)
          const urls = Array.isArray(manifest.assets) ? manifest.assets.map((a) => a.url) : []
          const keepHrefSet = new Set(urls.map((u) => new URL(u, self.registration.scope).href))
          await Promise.allSettled(
            urls.map(async (u) => {
              const assetRes = await fetch(u, { cache: 'no-cache' })
              if (assetRes.ok) await cache.put(new URL(u, self.registration.scope).href, assetRes)
            }),
          )
          // Prune superseded hashed /assets/ files from previous builds
          const existingKeys = await cache.keys()
          await Promise.allSettled(
            existingKeys
              .filter((k) => k.url.includes('/assets/') && !keepHrefSet.has(k.url))
              .map((k) => cache.delete(k)),
          )
        }
      } catch {
        // Offline during install: user can trigger explicit save once online.
      }
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => !KNOWN_CACHES.has(k)).map((k) => caches.delete(k)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Let the application's offline manager handle JSON manifests, catalog, lesson packs, and per-lesson audio directly.
  if (
    url.pathname.endsWith('/shell-manifest.json') ||
    url.pathname.endsWith('/lessons/catalog.json') ||
    /\/lessons\/[A-Z]\d\.json$/.test(url.pathname) ||
    /\/audio\/[A-Z]\d\/[^/]+\.mp3$/.test(url.pathname)
  ) {
    return
  }

  // Navigation requests (SPA): Network-First with 2s timeout fallback to SHELL_CACHE.
  // Online users immediately see the latest release on first load; offline/flaky resort Wi-Fi
  // falls back to cache well under the 3s cold-start target.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const shellCache = await caches.open(SHELL_CACHE)
        const indexUrl = new URL('./index.html', self.registration.scope).href
        const rootUrl = new URL('./', self.registration.scope).href
        try {
          const fresh = await fetchWithTimeout(indexUrl, NAV_TIMEOUT_MS, { cache: 'no-cache' })
          if (fresh && fresh.ok) {
            await Promise.allSettled([
              shellCache.put(rootUrl, fresh.clone()),
              shellCache.put(indexUrl, fresh.clone()),
            ])
            return fresh
          }
        } catch {
          // Offline or timeout — serve cached shell below.
        }
        const cached = (await shellCache.match(indexUrl)) || (await shellCache.match(rootUrl))
        if (cached) return cached
        return new Response(
          '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>下一趟 · 当前离线</title><body style="font-family:sans-serif;padding:24px;color:#102b43;background:#f7fafc"><h1>当前没有网络</h1><p>应用页面尚未离线保存。请联网后打开并点击“保存到雪场卡”。</p></body></html>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        )
      })(),
    )
    return
  }

  // Static app shell assets (hashed JS/CSS/icons/manifest): cache-first from SHELL_CACHE.
  if (
    url.pathname.includes('/assets/') ||
    url.pathname.includes('/icons/') ||
    url.pathname.endsWith('/manifest.webmanifest')
  ) {
    event.respondWith(
      (async () => {
        const shellCache = await caches.open(SHELL_CACHE)
        const cached = await shellCache.match(url.href)
        if (cached) return cached
        try {
          const res = await fetch(request)
          if (res.ok) await shellCache.put(url.href, res.clone())
          return res
        } catch {
          return new Response('', { status: 503 })
        }
      })(),
    )
  }
})
