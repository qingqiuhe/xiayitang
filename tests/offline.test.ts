import fs from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BUNDLED_CATALOG } from '../src/data/catalog.generated.ts'
import { LESSON_MAP } from '../src/data/lessons.ts'
import {
  clearAllLessonCaches,
  estimateLessonSave,
  formatBytes,
  LESSON_CACHE_NAME,
  loadLessonPack,
  readCachedAudioBlobUrl,
  reconcileOfflineLessons,
  removeLessonOffline,
  saveLessonOffline,
  SHELL_CACHE_NAME,
} from '../src/engine/offline.ts'
import { evaluateAndCreateLog } from '../src/engine/recommender.ts'
import { loadAppState, saveLogs } from '../src/engine/storage.ts'
import type { LessonCatalog } from '../src/types/domain.ts'

const publicDir = path.resolve(import.meta.dirname, '..', 'public')

class FakeCache {
  entries = new Map<string, { body: Uint8Array; status: number; headers: Record<string, string> }>()
  throwOnPut: Error | null = null

  async put(req: RequestInfo | URL, res: Response): Promise<void> {
    if (this.throwOnPut) throw this.throwOnPut
    const url = typeof req === 'string' ? req : req instanceof URL ? req.href : req.url
    const buf = await res.clone().arrayBuffer()
    const headers: Record<string, string> = {}
    res.headers.forEach((v, k) => {
      headers[k] = v
    })
    this.entries.set(url, { body: new Uint8Array(buf), status: res.status, headers })
  }

  async match(req: RequestInfo | URL): Promise<Response | undefined> {
    const url = typeof req === 'string' ? req : req instanceof URL ? req.href : req.url
    const hit = this.entries.get(url)
    if (!hit) return undefined
    return new Response(hit.body.slice(), { status: hit.status, headers: hit.headers })
  }

  async delete(req: RequestInfo | URL): Promise<boolean> {
    const url = typeof req === 'string' ? req : req instanceof URL ? req.href : req.url
    return this.entries.delete(url)
  }

  async keys(): Promise<Array<{ url: string }>> {
    return [...this.entries.keys()].map((url) => ({ url }))
  }
}

class FakeCacheStorage {
  stores = new Map<string, FakeCache>()

  async open(name: string): Promise<FakeCache> {
    let store = this.stores.get(name)
    if (!store) {
      store = new FakeCache()
      this.stores.set(name, store)
    }
    return store
  }

  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name)
  }

  async keys(): Promise<string[]> {
    return [...this.stores.keys()]
  }

  async match(req: RequestInfo | URL): Promise<Response | undefined> {
    for (const store of this.stores.values()) {
      const hit = await store.match(req)
      if (hit) return hit
    }
    return undefined
  }
}

class FakeLocalStorage {
  map = new Map<string, string>()
  getItem(k: string) {
    return this.map.get(k) ?? null
  }
  setItem(k: string, v: string) {
    this.map.set(k, v)
  }
  removeItem(k: string) {
    this.map.delete(k)
  }
  clear() {
    this.map.clear()
  }
}

const d2Item = BUNDLED_CATALOG.lessons.find((l) => l.id === 'D2')!

const SHELL_MANIFEST = {
  version: '1.0.0',
  isDev: false,
  assets: [
    { url: './', bytes: 1000 },
    { url: './index.html', bytes: 1000 },
    { url: './manifest.webmanifest', bytes: 500 },
    { url: './lessons/catalog.json', bytes: 2000 },
    { url: './assets/index-abc.js', bytes: 120000 },
    { url: './assets/index-abc.css', bytes: 15000 },
  ],
  totalBytes: 138500,
}

describe('T06 · Offline CacheStorage save, verification, rollback, and reconciliation', () => {
  let fakeCaches: FakeCacheStorage
  let fakeStorage: FakeLocalStorage
  let fetchHandler: (url: string) => Response | Promise<Response>

  beforeEach(() => {
    fakeCaches = new FakeCacheStorage()
    fakeStorage = new FakeLocalStorage()
    vi.stubGlobal('window', {
      location: { href: 'http://localhost:4173/#/learn/D2', hostname: 'localhost' },
      isSecureContext: true,
      caches: fakeCaches,
      localStorage: fakeStorage,
    })
    vi.stubGlobal('caches', fakeCaches)

    fetchHandler = (url: string) => {
      if (url.endsWith('/shell-manifest.json')) {
        return new Response(JSON.stringify(SHELL_MANIFEST), { status: 200 })
      }
      if (url.endsWith('/index.html') || url === 'http://localhost:4173/') {
        return new Response('<script src="./assets/index-abc.js"></script><link href="./assets/index-abc.css">', { status: 200 })
      }
      if (url.endsWith('/manifest.webmanifest')) {
        return new Response('{"name":"下一趟"}', { status: 200 })
      }
      if (url.endsWith('/lessons/catalog.json')) {
        return new Response(JSON.stringify(BUNDLED_CATALOG), { status: 200 })
      }
      if (url.endsWith('/assets/index-abc.js')) {
        return new Response('console.log("ok")', { status: 200 })
      }
      if (url.endsWith('/assets/index-abc.css')) {
        return new Response('body{}', { status: 200 })
      }
      const m = url.match(/\/lessons\/([A-Z]\d)\.json$/)
      if (m) {
        const builtPath = path.join(publicDir, 'lessons', `${m[1]}.json`)
        return new Response(fs.readFileSync(builtPath, 'utf-8'), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        })
      }
      const am = url.match(/\/audio\/([A-Z]\d)\/([^/]+\.mp3)$/)
      if (am) {
        const mp3Path = path.join(publicDir, 'audio', am[1], am[2])
        if (fs.existsSync(mp3Path)) {
          return new Response(new Uint8Array(fs.readFileSync(mp3Path)), {
            status: 200,
            headers: { 'Content-Type': 'audio/mpeg' },
          })
        }
      }
      return new Response('Not found', { status: 404 })
    }

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
        return fetchHandler(url)
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('estimates size including shell once, then only lesson+audio bytes after caching', async () => {
    const est1 = await estimateLessonSave(d2Item)
    expect(est1.shellAlreadyCached).toBe(false)
    expect(est1.audioCount).toBe(4)
    expect(est1.audioBytes).toBeGreaterThan(100_000)
    expect(est1.totalBytes).toBe(d2Item.bytes + SHELL_MANIFEST.totalBytes)
    expect(est1.includes.some((x) => x.includes('离线讲解语音'))).toBe(true)
    expect(est1.excludes.some((x) => x.includes('PDF'))).toBe(true)

    const saved = await saveLessonOffline('D2', d2Item)
    expect(saved.ok).toBe(true)
    expect(saved.status?.verified).toBe(true)
    expect(saved.status?.bytes).toBe(d2Item.bytes)

    const est2 = await estimateLessonSave(d2Item, saved.status)
    expect(est2.shellAlreadyCached).toBe(true)
    expect(est2.totalBytes).toBe(d2Item.bytes)
  })

  it('serves saved D2 (and cached audio blob URL) offline and blocks unsaved D4 offline', async () => {
    const saved = await saveLessonOffline('D2', d2Item)
    expect(saved.ok).toBe(true)

    const d2Offline = await loadLessonPack('D2', false)
    expect(d2Offline.status).toBe('ok')
    if (d2Offline.status === 'ok') {
      expect(d2Offline.source).toBe('cache')
      expect(d2Offline.lesson.id).toBe('D2')
      expect(d2Offline.lesson.explainer.segments[0].audioUrl).toBe('./audio/D2/d2-s1.mp3')
    }

    const blobUrl = await readCachedAudioBlobUrl('./audio/D2/d2-s1.mp3')
    expect(blobUrl).toMatch(/^blob:/)
    if (blobUrl) URL.revokeObjectURL(blobUrl)
    expect(await readCachedAudioBlobUrl('./audio/D4/d4-s1.mp3')).toBeNull()

    const d4Offline = await loadLessonPack('D4', false)
    expect(d4Offline.status).toBe('offline_unavailable')
  })

  it('invalidates offline status if a cached MP3 clip is deleted and preserves old version on audio download failure', async () => {
    await saveLessonOffline('D2', d2Item)
    const lessonStore = await fakeCaches.open(LESSON_CACHE_NAME)
    await lessonStore.delete('http://localhost:4173/audio/D2/d2-s2.mp3')
    expect((await reconcileOfflineLessons(BUNDLED_CATALOG)).D2.verified).toBe(false)

    // Re-save cleanly, then fail an audio fetch during an update
    expect((await saveLessonOffline('D2', d2Item)).ok).toBe(true)
    const base = fetchHandler
    fetchHandler = (url) => {
      if (url.endsWith('/audio/D2/d2-s3.mp3')) return new Response('err', { status: 503 })
      return base(url)
    }
    const failUpdate = await saveLessonOffline('D2', { ...d2Item, version: '1.1.0' })
    expect(failUpdate.ok).toBe(false)
    expect((await reconcileOfflineLessons(BUNDLED_CATALOG)).D2.verified).toBe(true)
  })

  it('retries once on transient 403/500 when online', async () => {
    let calls = 0
    const base = fetchHandler
    fetchHandler = (url) => {
      if (url.endsWith('/lessons/D3.json')) {
        calls += 1
        if (calls === 1) return new Response('Forbidden', { status: 403 })
      }
      return base(url)
    }
    const res = await loadLessonPack('D3', true)
    expect(calls).toBe(2)
    expect(res.status).toBe('ok')
  })

  it('strips stale offline badge after cache wipe while keeping practice logs intact', async () => {
    await saveLessonOffline('D2', d2Item)
    const log = evaluateAndCreateLog({
      lesson: LESSON_MAP.D2,
      resultId: 'stable',
      existingLogs: [],
      terrainChanged: false,
      submissionToken: 'tok-keep',
    })!
    saveLogs([log], fakeStorage)

    // Simulate user clearing CacheStorage directly
    fakeCaches.stores.delete(LESSON_CACHE_NAME)
    const reconciled = await reconcileOfflineLessons(BUNDLED_CATALOG)
    expect(reconciled.D2.verified).toBe(false)

    // Practice logs are stored separately and survive cache clear
    const state = loadAppState(fakeStorage)
    expect(state.logs).toHaveLength(1)
    expect(state.logs[0].id).toBe(log.id)
  })

  it('preserves working cached version when update fails validation or HTTP 500', async () => {
    await saveLessonOffline('D2', d2Item)

    const base = fetchHandler
    fetchHandler = (url) => {
      if (url.endsWith('/lessons/D2.json')) {
        return new Response('{"broken": true}', { status: 200 })
      }
      return base(url)
    }

    const updateRes = await saveLessonOffline('D2', { ...d2Item, version: '1.1.0' })
    expect(updateRes.ok).toBe(false)

    const stillCached = await loadLessonPack('D2', false)
    expect(stillCached.status).toBe('ok')
    if (stillCached.status === 'ok') {
      expect(stillCached.lesson.version).toBe('1.0.0')
    }

    // Also test HTTP 500
    fetchHandler = (url) => {
      if (url.endsWith('/lessons/D2.json')) return new Response('err', { status: 500 })
      return base(url)
    }
    const update500 = await saveLessonOffline('D2', { ...d2Item, version: '1.1.0' })
    expect(update500.ok).toBe(false)
    expect((await loadLessonPack('D2', false)).status).toBe('ok')
  })

  it('refuses saving withdrawn lessons and exposes updateAvailable flag', async () => {
    await saveLessonOffline('D2', d2Item)
    const updatedCatalog: LessonCatalog = {
      ...BUNDLED_CATALOG,
      lessons: BUNDLED_CATALOG.lessons.map((l) =>
        l.id === 'D2'
          ? { ...l, version: '1.1.0' }
          : l.id === 'D3'
            ? { ...l, withdrawn: true, withdrawnReason: '测试撤回' }
            : l,
      ),
    }
    const rec = await reconcileOfflineLessons(updatedCatalog)
    expect(rec.D2.updateAvailable).toBe(true)
    expect(rec.D3.withdrawn).toBe(true)

    const d3Withdrawn = updatedCatalog.lessons.find((l) => l.id === 'D3')!
    const saveRes = await saveLessonOffline('D3', d3Withdrawn)
    expect(saveRes.ok).toBe(false)
    expect(saveRes.error).toContain('撤回')
  })

  it('never reports verified when CacheStorage.put throws QuotaExceededError', async () => {
    const lessonStore = await fakeCaches.open(LESSON_CACHE_NAME)
    lessonStore.throwOnPut = new DOMException('Quota', 'QuotaExceededError')
    const res = await saveLessonOffline('D2', d2Item)
    expect(res.ok).toBe(false)
    const rec = await reconcileOfflineLessons(BUNDLED_CATALOG)
    expect(rec.D2.verified).toBe(false)
  })

  it('saves, reconciles, and loads expanded Stage A (A1) and Stage E (E6) packs offline', async () => {
    const a1Item = BUNDLED_CATALOG.lessons.find((l) => l.id === 'A1')!
    const e6Item = BUNDLED_CATALOG.lessons.find((l) => l.id === 'E6')!
    expect((await saveLessonOffline('A1', a1Item)).ok).toBe(true)
    expect((await saveLessonOffline('E6', e6Item)).ok).toBe(true)
    const rec = await reconcileOfflineLessons(BUNDLED_CATALOG)
    expect(rec.A1.verified).toBe(true)
    expect(rec.E6.verified).toBe(true)

    const a1Loaded = await loadLessonPack('A1', false)
    expect(a1Loaded.status).toBe('ok')
    if (a1Loaded.status === 'ok') expect(a1Loaded.lesson.id).toBe('A1')

    const e6Loaded = await loadLessonPack('E6', false)
    expect(e6Loaded.status).toBe('ok')
    if (e6Loaded.status === 'ok') expect(e6Loaded.lesson.id).toBe('E6')
  })

  it('removes a single cached lesson together with its MP3 clips and clears all caches cleanly', async () => {
    await saveLessonOffline('D2', d2Item)
    await removeLessonOffline('D2')
    expect((await reconcileOfflineLessons(BUNDLED_CATALOG)).D2.verified).toBe(false)
    const lessonStore = await fakeCaches.open(LESSON_CACHE_NAME)
    const remainingAudio = (await lessonStore.keys()).filter((k) => k.url.includes('/audio/D2/'))
    expect(remainingAudio).toHaveLength(0)
    await clearAllLessonCaches()
    expect(await fakeCaches.keys()).not.toContain(SHELL_CACHE_NAME)
    expect(formatBytes(16581)).toBe('16.2 KB')
    expect(formatBytes(0)).toBe('0 B')
  })
})
