import { BUNDLED_CATALOG } from '../data/catalog.generated.ts'
import {
  PUBLISHED_LESSON_IDS,
  type LessonCatalog,
  type LessonCatalogItem,
  type LessonId,
  type LessonPack,
  type OfflineLessonStatus,
} from '../types/domain.ts'
import { loadOfflineMeta, saveOfflineMeta, type OfflineMetaEntry } from './storage.ts'

export const SHELL_CACHE_NAME = 'xiayitang-shell-v3'
export const LESSON_CACHE_NAME = 'xiayitang-lessons-v2'

interface ShellManifest {
  version: string
  isDev?: boolean
  assets: Array<{ url: string; bytes: number }>
  totalBytes: number
}

function getBaseHref(): string {
  if (typeof window === 'undefined') return 'http://localhost/'
  const url = new URL('./', window.location.href)
  return url.href
}

export function resolveAppUrl(rel: string): string {
  return new URL(rel, getBaseHref()).href
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`
  return `${(kb / 1024).toFixed(2)} MB`
}

export function isCacheStorageSupported(): boolean {
  try {
    return typeof window !== 'undefined' && 'caches' in window && typeof window.caches?.open === 'function'
  } catch {
    return false
  }
}

export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    return
  }
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {
      // Service worker unavailable; offline check will report accurately.
    })
  })
}

export function isValidLessonPack(data: unknown, expectedId?: LessonId): data is LessonPack {
  if (!data || typeof data !== 'object') return false
  const o = data as Record<string, unknown>
  if (typeof o.id !== 'string') return false
  if (expectedId && o.id !== expectedId) return false
  if (typeof o.version !== 'string' || typeof o.ruleVersion !== 'string') return false
  if (!o.diagram || typeof o.diagram !== 'object') return false
  const d = o.diagram as Record<string, unknown>
  if (!Array.isArray(d.phases) || d.phases.length !== 3) return false
  if (!Array.isArray(d.tracks) || d.tracks.length !== 2) return false
  if (!o.explainer || typeof o.explainer !== 'object') return false
  const ex = o.explainer as Record<string, unknown>
  if (!Array.isArray(ex.segments) || ex.segments.length < 2) return false
  if (!Array.isArray(o.rules) || o.rules.length < 4) return false
  if (!o.snowCard || typeof o.snowCard !== 'object') return false
  return true
}

export async function fetchShellManifest(): Promise<ShellManifest | null> {
  try {
    const res = await fetch(resolveAppUrl('./shell-manifest.json'), { cache: 'no-store' })
    if (!res.ok) return null
    const data = (await res.json()) as ShellManifest
    if (!Array.isArray(data.assets)) return null
    return data
  } catch {
    return null
  }
}

export async function checkShellCached(): Promise<boolean> {
  if (!isCacheStorageSupported()) return false
  try {
    const cache = await caches.open(SHELL_CACHE_NAME)
    const rootRes = (await cache.match(resolveAppUrl('./'))) || (await cache.match(resolveAppUrl('./index.html')))
    if (!rootRes || !rootRes.ok) return false
    const manifestRes = await cache.match(resolveAppUrl('./manifest.webmanifest'))
    if (!manifestRes || !manifestRes.ok) return false
    const html = await rootRes.clone().text()
    const isProdHtml = html.includes('/assets/') || html.includes('./assets/')
    if (isProdHtml) {
      const keys = await cache.keys()
      const hasJs = keys.some((k) => /\.js($|\?)/.test(k.url))
      const hasCss = keys.some((k) => /\.css($|\?)/.test(k.url))
      return hasJs && hasCss
    }
    return true
  } catch {
    return false
  }
}

export async function fetchLatestCatalog(): Promise<LessonCatalog> {
  try {
    const res = await fetch(resolveAppUrl('./lessons/catalog.json'), { cache: 'no-store' })
    if (res.ok) {
      const parsed = (await res.json()) as LessonCatalog
      if (parsed && Array.isArray(parsed.lessons) && parsed.lessons.length > 0) {
        if (isCacheStorageSupported()) {
          const cache = await caches.open(SHELL_CACHE_NAME)
          await cache.put(resolveAppUrl('./lessons/catalog.json'), new Response(JSON.stringify(parsed), {
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
          }))
        }
        return parsed
      }
    }
  } catch {
    // Offline or network error: try cached catalog, then bundled catalog metadata.
  }

  if (isCacheStorageSupported()) {
    try {
      const cached = await caches.match(resolveAppUrl('./lessons/catalog.json'))
      if (cached && cached.ok) {
        const parsed = (await cached.json()) as LessonCatalog
        if (parsed && Array.isArray(parsed.lessons)) return parsed
      }
    } catch {
      // Ignore cache error
    }
  }

  return BUNDLED_CATALOG
}

export interface OfflineSaveEstimate {
  lessonBytes: number
  audioBytes: number
  audioCount: number
  shellBytes: number
  shellAlreadyCached: boolean
  totalBytes: number
  isUpdate: boolean
  cacheSupported: boolean
  includes: string[]
  excludes: string[]
}

function getLessonAudioUrls(lesson: LessonPack): string[] {
  const seen = new Set<string>()
  const urls: string[] = []
  for (const seg of lesson.explainer.segments) {
    if (seg.audioUrl && !seen.has(seg.audioUrl)) {
      seen.add(seg.audioUrl)
      urls.push(seg.audioUrl)
    }
  }
  return urls
}

export async function estimateLessonSave(
  item: LessonCatalogItem,
  currentStatus?: OfflineLessonStatus,
): Promise<OfflineSaveEstimate> {
  const cacheSupported = isCacheStorageSupported()
  const shellAlreadyCached = cacheSupported ? await checkShellCached() : false
  let shellBytes = 0
  if (!shellAlreadyCached && cacheSupported) {
    const manifest = await fetchShellManifest()
    shellBytes = manifest ? manifest.totalBytes : 240 * 1024
  }
  const lessonBytes = item.bytes
  const audioBytes = item.audioBytes ?? 0
  const audioCount = item.audioCount ?? 0
  return {
    lessonBytes,
    audioBytes,
    audioCount,
    shellBytes,
    shellAlreadyCached,
    totalBytes: lessonBytes + shellBytes,
    isUpdate: Boolean(currentStatus?.verified && currentStatus.updateAvailable),
    cacheSupported,
    includes: [
      `《${item.shortTitle}》完整文字讲解与前置条件`,
      '三阶段俯视路线图数据与文字替代说明',
      '内置原创动态拆解演示、分秒字幕与离线讲解语音（无需额外视频文件）',
      '雪场练习卡、安全暂停条件与本课全部复盘规则',
      'CASI 教材书名、章节、印刷页码与中文摘要',
      ...(shellAlreadyCached ? [] : ['应用页面框架（首次保存后其他课程共用）']),
    ],
    excludes: [
      'CASI 教材 PDF 原文与外部在线网页',
      '雪道安全守则外部网页链接（核心安全提示已内嵌在卡内）',
    ],
  }
}

export interface SaveLessonOfflineResult {
  ok: boolean
  error?: string
  status?: OfflineLessonStatus
}

/**
 * Saves the app shell (if needed), the requested lesson JSON pack, and its narration MP3 clips
 * into CacheStorage, validates everything BEFORE replacing any existing cached copy,
 * and reads back every required resource to verify offline readability before returning ok: true.
 */
export async function saveLessonOffline(
  lessonId: LessonId,
  catalogItem: LessonCatalogItem,
): Promise<SaveLessonOfflineResult> {
  if (!isCacheStorageSupported()) {
    return {
      ok: false,
      error: '当前浏览器环境不支持离线缓存（需使用 HTTPS 或受支持的现代浏览器）。',
    }
  }

  if (catalogItem.withdrawn) {
    return {
      ok: false,
      error: '该课程已被撤回，无法保存用于上雪练习。',
    }
  }

  try {
    // 1. Fetch & validate lesson pack BEFORE touching existing cached entry
    const lessonUrl = resolveAppUrl(`./lessons/${lessonId}.json`)
    const lessonRes = await fetch(lessonUrl, { cache: 'no-store' })
    if (!lessonRes.ok) {
      return { ok: false, error: `下载课程包失败（HTTP ${lessonRes.status}），已保留原有可用状态。` }
    }
    const lessonText = await lessonRes.text()
    let parsedLesson: unknown
    try {
      parsedLesson = JSON.parse(lessonText)
    } catch {
      return { ok: false, error: '课程包内容校验失败，未替换旧版本。' }
    }
    if (!isValidLessonPack(parsedLesson, lessonId)) {
      return { ok: false, error: '课程包缺少必需字段（图解、雪场卡或规则），未保存。' }
    }
    if (parsedLesson.publish.withdrawn) {
      return { ok: false, error: '该课程已被撤回，无法保存用于上雪练习。' }
    }

    // 2. Fetch all referenced MP3 narration clips into memory BEFORE replacing existing cache
    const audioUrls = getLessonAudioUrls(parsedLesson)
    const fetchedAudio: Array<{ rel: string; fullUrl: string; buf: ArrayBuffer; bytes: number }> = []
    for (const rel of audioUrls) {
      const fullUrl = resolveAppUrl(rel)
      let res: Response
      try {
        res = await fetch(fullUrl, { cache: 'no-cache' })
      } catch {
        return { ok: false, error: '下载本课讲解语音失败，已保留原有可用状态。' }
      }
      if (!res.ok) {
        return {
          ok: false,
          error: `下载本课讲解语音失败（HTTP ${res.status}），已保留原有可用状态。`,
        }
      }
      const buf = await res.arrayBuffer()
      if (buf.byteLength === 0) {
        return { ok: false, error: '讲解语音内容为空，未替换旧版本。' }
      }
      fetchedAudio.push({ rel, fullUrl, buf, bytes: buf.byteLength })
    }

    // 3. Ensure app shell is cached and readable
    const shellCache = await caches.open(SHELL_CACHE_NAME)
    const manifest = await fetchShellManifest()
    const shellUrls = manifest?.assets?.length
      ? manifest.assets.map((a) => a.url)
      : ['./', './index.html', './manifest.webmanifest', './icons/icon.svg', './lessons/catalog.json']

    const failedShellUrls: string[] = []
    for (const rel of shellUrls) {
      const full = resolveAppUrl(rel)
      try {
        const res = await fetch(full, { cache: 'reload' })
        if (res.ok) {
          await shellCache.put(full, res.clone())
        } else {
          const existing = await shellCache.match(full)
          if (!existing) failedShellUrls.push(rel)
        }
      } catch {
        const existing = await shellCache.match(full)
        if (!existing) failedShellUrls.push(rel)
      }
    }

    // Require index/root and JS/CSS (in prod builds) to be present
    const criticalFailed = failedShellUrls.filter(
      (u) => u === './' || u === './index.html' || u.endsWith('.js') || u.endsWith('.css'),
    )
    if (criticalFailed.length > 0) {
      return {
        ok: false,
        error: '应用核心页面缓存未完成，请确认网络畅通后重试。',
      }
    }

    // 4. Commit validated lesson pack and audio clips into LESSON_CACHE
    const lessonCache = await caches.open(LESSON_CACHE_NAME)
    const jsonBytes = new TextEncoder().encode(lessonText).byteLength
    let totalAudioBytes = 0
    for (const clip of fetchedAudio) {
      await lessonCache.put(
        clip.fullUrl,
        new Response(clip.buf.slice(0), {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'X-Xiayitang-Version': parsedLesson.version,
          },
        }),
      )
      totalAudioBytes += clip.bytes
    }

    await lessonCache.put(
      lessonUrl,
      new Response(lessonText, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'X-Xiayitang-Version': parsedLesson.version,
        },
      }),
    )

    // Prune any superseded cached audio clips for this lesson
    const keepAudioSet = new Set(fetchedAudio.map((c) => c.fullUrl))
    const audioPrefix = `/audio/${lessonId}/`
    const existingKeys = await lessonCache.keys()
    for (const key of existingKeys) {
      if (key.url.includes(audioPrefix) && !keepAudioSet.has(key.url)) {
        await lessonCache.delete(key)
      }
    }

    // 5. Read-back verification (never report offline-ready without reading back!)
    const verifyLesson = await lessonCache.match(lessonUrl)
    const verifyShell =
      (await shellCache.match(resolveAppUrl('./'))) ||
      (await shellCache.match(resolveAppUrl('./index.html')))
    if (!verifyLesson || !verifyLesson.ok || !verifyShell || !verifyShell.ok) {
      return {
        ok: false,
        error: '保存后校验失败：缓存未能读回。请检查浏览器存储空间或隐私设置。',
      }
    }
    const verifyText = await verifyLesson.text()
    const verifyParsed = JSON.parse(verifyText)
    if (!isValidLessonPack(verifyParsed, lessonId)) {
      await lessonCache.delete(lessonUrl)
      return { ok: false, error: '缓存校验未通过，已移除损坏副本。' }
    }
    for (const clip of fetchedAudio) {
      const verifyClip = await lessonCache.match(clip.fullUrl)
      if (!verifyClip || !verifyClip.ok) {
        return { ok: false, error: '保存后校验失败：部分讲解语音未能读回。请重试。' }
      }
      const verifyBuf = await verifyClip.arrayBuffer()
      if (verifyBuf.byteLength !== clip.bytes) {
        await lessonCache.delete(clip.fullUrl)
        return { ok: false, error: '保存后校验失败：部分讲解语音不完整。请重试。' }
      }
    }

    const totalBytes = jsonBytes + totalAudioBytes
    const entry: OfflineMetaEntry = {
      lessonId,
      version: parsedLesson.version,
      bytes: totalBytes,
      savedAt: Date.now(),
    }
    const meta = loadOfflineMeta()
    meta[lessonId] = entry
    saveOfflineMeta(meta)

    return {
      ok: true,
      status: {
        lessonId,
        verified: true,
        version: parsedLesson.version,
        bytes: totalBytes,
        savedAt: entry.savedAt,
        updateAvailable: false,
        latestVersion: catalogItem.version,
        withdrawn: false,
      },
    }
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    if (name === 'QuotaExceededError') {
      return { ok: false, error: '设备存储空间不足，未能完成离线保存。' }
    }
    return {
      ok: false,
      error: '离线保存失败（可能已断网或存储受限），已保留原有可用内容。',
    }
  }
}

export async function removeLessonOffline(lessonId: LessonId): Promise<void> {
  if (isCacheStorageSupported()) {
    try {
      const cache = await caches.open(LESSON_CACHE_NAME)
      await cache.delete(resolveAppUrl(`./lessons/${lessonId}.json`))
      const audioPrefix = `/audio/${lessonId}/`
      const keys = await cache.keys()
      for (const key of keys) {
        if (key.url.includes(audioPrefix)) {
          await cache.delete(key)
        }
      }
    } catch {
      // ignore
    }
  }
  const meta = loadOfflineMeta()
  delete meta[lessonId]
  saveOfflineMeta(meta)
}

export async function clearAllLessonCaches(): Promise<void> {
  if (isCacheStorageSupported()) {
    try {
      await caches.delete(LESSON_CACHE_NAME)
      await caches.delete(SHELL_CACHE_NAME)
    } catch {
      // ignore
    }
  }
  saveOfflineMeta({})
}

/**
 * Re-verifies every published lesson's actual readability in CacheStorage (including audio clips
 * declared on the cached lesson pack). Returning v0.2.0 copies without audioUrl remain verified
 * and surface `updateAvailable: true` so users are prompted to download the v0.3.0 narration clips.
 */
export async function reconcileOfflineLessons(
  catalog: LessonCatalog,
): Promise<Record<LessonId, OfflineLessonStatus>> {
  const meta = loadOfflineMeta()
  const updatedMeta: Partial<Record<LessonId, OfflineMetaEntry>> = {}
  const result = {} as Record<LessonId, OfflineLessonStatus>
  const supported = isCacheStorageSupported()
  const shellOk = supported ? await checkShellCached() : false
  let lessonCache: Cache | null = null
  if (supported && shellOk) {
    try {
      lessonCache = await caches.open(LESSON_CACHE_NAME)
    } catch {
      lessonCache = null
    }
  }

  const byId = new Map<LessonId, LessonCatalogItem>(catalog.lessons.map((l) => [l.id, l]))

  for (const id of PUBLISHED_LESSON_IDS) {
    const item = byId.get(id)
    const withdrawn = Boolean(item?.withdrawn)
    const withdrawnReason = item?.withdrawnReason
    const latestVersion = item?.version ?? null

    let verified = false
    let cachedVersion: string | null = null
    let cachedBytes: number | null = null
    let savedAt: number | null = meta[id]?.savedAt ?? null

    if (lessonCache && shellOk) {
      try {
        const res = await lessonCache.match(resolveAppUrl(`./lessons/${id}.json`))
        if (res && res.ok) {
          const text = await res.text()
          const parsed = JSON.parse(text)
          if (isValidLessonPack(parsed, id)) {
            let sumBytes = new TextEncoder().encode(text).byteLength
            let audioOk = true
            for (const rel of getLessonAudioUrls(parsed)) {
              const audioRes = await lessonCache.match(resolveAppUrl(rel))
              if (!audioRes || !audioRes.ok) {
                audioOk = false
                break
              }
              const buf = await audioRes.arrayBuffer()
              if (buf.byteLength === 0) {
                audioOk = false
                break
              }
              sumBytes += buf.byteLength
            }
            if (audioOk) {
              verified = true
              cachedVersion = parsed.version
              cachedBytes = sumBytes
              savedAt = savedAt ?? Date.now()
              updatedMeta[id] = {
                lessonId: id,
                version: cachedVersion,
                bytes: cachedBytes,
                savedAt,
              }
            }
          }
        }
      } catch {
        verified = false
      }
    }

    result[id] = {
      lessonId: id,
      verified,
      version: cachedVersion,
      bytes: cachedBytes,
      savedAt: verified ? savedAt : null,
      updateAvailable: Boolean(verified && latestVersion && cachedVersion && latestVersion !== cachedVersion),
      latestVersion,
      withdrawn,
      withdrawnReason,
    }
  }

  saveOfflineMeta(updatedMeta)
  return result
}

export type LoadLessonResult =
  | { status: 'ok'; lesson: LessonPack; source: 'network' | 'cache' }
  | { status: 'offline_unavailable'; reason: string }
  | { status: 'error'; reason: string }

export async function readCachedLesson(lessonId: LessonId): Promise<LessonPack | null> {
  if (!isCacheStorageSupported()) return null
  try {
    const cache = await caches.open(LESSON_CACHE_NAME)
    const res = await cache.match(resolveAppUrl(`./lessons/${lessonId}.json`))
    if (!res || !res.ok) return null
    const parsed = await res.json()
    return isValidLessonPack(parsed, lessonId) ? parsed : null
  } catch {
    return null
  }
}

/**
 * Reads a cached MP3 narration clip from LESSON_CACHE and returns an object URL
 * (avoids iOS Safari Range-request quirks with Service Worker cached audio).
 * Caller must revoke the returned URL when no longer needed.
 */
export async function readCachedAudioBlobUrl(audioUrl: string): Promise<string | null> {
  if (!isCacheStorageSupported()) return null
  try {
    const cache = await caches.open(LESSON_CACHE_NAME)
    const res = await cache.match(resolveAppUrl(audioUrl))
    if (!res || !res.ok) return null
    const blob = await res.blob()
    if (blob.size === 0) return null
    return URL.createObjectURL(blob)
  } catch {
    return null
  }
}

export async function loadLessonPack(
  lessonId: LessonId,
  isOnline: boolean,
): Promise<LoadLessonResult> {
  if (!isOnline) {
    const cached = await readCachedLesson(lessonId)
    if (cached) return { status: 'ok', lesson: cached, source: 'cache' }
    return {
      status: 'offline_unavailable',
      reason: '当前处于离线状态，且这节课尚未离线保存。请联网后打开并点击“保存到雪场卡”。',
    }
  }

  const url = resolveAppUrl(`./lessons/${lessonId}.json`)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, { cache: 'no-cache' })
      if (res.ok) {
        const parsed = await res.json()
        if (isValidLessonPack(parsed, lessonId)) {
          return { status: 'ok', lesson: parsed, source: 'network' }
        }
        break
      }
      if (res.status === 404) break
    } catch {
      // Transient error or offline
    }
    if (attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 160))
    }
  }

  const cached = await readCachedLesson(lessonId)
  if (cached) return { status: 'ok', lesson: cached, source: 'cache' }

  return {
    status: 'offline_unavailable',
    reason: '暂时无法联网加载这节课，且本机尚未保存它的离线副本。',
  }
}
