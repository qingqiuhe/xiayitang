import {
  PUBLISHED_LESSON_IDS,
  type LessonId,
  type PracticeLog,
  type SafetyRecoveryRecord,
  type UserPrefs,
} from '../types/domain.ts'

export const STORAGE_KEYS = {
  logs: 'xiayitang.logs.v1',
  prefs: 'xiayitang.prefs.v1',
  clearedUnsafe: 'xiayitang.clearedUnsafe.v1',
  offlineMeta: 'xiayitang.offlineMeta.v1',
} as const

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function createDefaultPrefs(): UserPrefs {
  return {
    onboarding: {
      completed: false,
      canStop: null,
      canLinkTurns: null,
    },
    lastLessonId: 'D2',
    lastPhaseByLesson: {},
    terrainChangedPending: false,
    confirmedTerrainLessons: {},
    hasSeenSaveLossNotice: false,
    declinedTargetLogId: null,
    safetyRecovery: null,
  }
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
  } catch {
    return null
  }
}

export interface StorageProbeResult {
  writable: boolean
  reason?: string
}

export function probeStorage(storage: StorageLike | null = getBrowserStorage()): StorageProbeResult {
  if (!storage) {
    return { writable: false, reason: '浏览器未开放本地存储权限。' }
  }
  const probeKey = 'xiayitang.__probe__'
  try {
    storage.setItem(probeKey, '1')
    const back = storage.getItem(probeKey)
    storage.removeItem(probeKey)
    if (back !== '1') {
      return { writable: false, reason: '本地存储写入后未能读回。' }
    }
    return { writable: true }
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    if (name === 'QuotaExceededError') {
      return { writable: false, reason: '浏览器本地存储空间不足。' }
    }
    return { writable: false, reason: '浏览器禁止写入本地存储（如隐私模式或禁用站点数据）。' }
  }
}

function isPublishedLessonId(val: unknown): val is LessonId {
  return typeof val === 'string' && (PUBLISHED_LESSON_IDS as readonly string[]).includes(val)
}

function isValidLog(item: unknown): item is PracticeLog {
  if (!item || typeof item !== 'object') return false
  const o = item as Record<string, unknown>
  return (
    typeof o.id === 'string' &&
    typeof o.timestamp === 'number' &&
    typeof o.localDate === 'string' &&
    isPublishedLessonId(o.lessonId) &&
    typeof o.resultId === 'string' &&
    typeof o.resultLabel === 'string' &&
    typeof o.ruleVersion === 'string' &&
    o.recommendation !== null &&
    typeof o.recommendation === 'object'
  )
}

export interface LoadedState {
  logs: PracticeLog[]
  prefs: UserPrefs
  clearedUnsafeIds: string[]
  storageWritable: boolean
  storageError: string | null
  recoveredFromCorruption: boolean
}

export function loadAppState(storage: StorageLike | null = getBrowserStorage()): LoadedState {
  const probe = probeStorage(storage)
  const fallback: LoadedState = {
    logs: [],
    prefs: createDefaultPrefs(),
    clearedUnsafeIds: [],
    storageWritable: probe.writable,
    storageError: probe.writable ? null : (probe.reason ?? '无法写入本地存储。'),
    recoveredFromCorruption: false,
  }

  if (!storage) return fallback

  let recoveredFromCorruption = false
  let logs: PracticeLog[] = []
  try {
    const rawLogs = storage.getItem(STORAGE_KEYS.logs)
    if (rawLogs) {
      const parsed = JSON.parse(rawLogs)
      if (Array.isArray(parsed)) {
        logs = parsed.filter(isValidLog).sort((a, b) => b.timestamp - a.timestamp)
        if (logs.length !== parsed.length) recoveredFromCorruption = true
      } else {
        recoveredFromCorruption = true
      }
    }
  } catch {
    recoveredFromCorruption = true
  }

  let prefs = createDefaultPrefs()
  try {
    const rawPrefs = storage.getItem(STORAGE_KEYS.prefs)
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs) as Partial<UserPrefs>
      if (parsed && typeof parsed === 'object') {
        prefs = {
          ...prefs,
          ...parsed,
          onboarding: {
            ...prefs.onboarding,
            ...(parsed.onboarding && typeof parsed.onboarding === 'object' ? parsed.onboarding : {}),
          },
          lastLessonId: isPublishedLessonId(parsed.lastLessonId) ? parsed.lastLessonId : 'D2',
          lastPhaseByLesson:
            parsed.lastPhaseByLesson && typeof parsed.lastPhaseByLesson === 'object'
              ? parsed.lastPhaseByLesson
              : {},
          confirmedTerrainLessons:
            parsed.confirmedTerrainLessons && typeof parsed.confirmedTerrainLessons === 'object'
              ? parsed.confirmedTerrainLessons
              : {},
        }
      }
    }
  } catch {
    recoveredFromCorruption = true
  }

  let clearedUnsafeIds: string[] = []
  try {
    const rawCleared = storage.getItem(STORAGE_KEYS.clearedUnsafe)
    if (rawCleared) {
      const parsed = JSON.parse(rawCleared)
      if (Array.isArray(parsed)) {
        clearedUnsafeIds = parsed.filter((x): x is string => typeof x === 'string')
      }
    }
  } catch {
    recoveredFromCorruption = true
  }

  return {
    logs,
    prefs,
    clearedUnsafeIds,
    storageWritable: probe.writable,
    storageError: probe.writable ? null : (probe.reason ?? '无法写入本地存储。'),
    recoveredFromCorruption,
  }
}

export interface SaveResult {
  ok: boolean
  error: string | null
}

function writeJson(
  key: string,
  value: unknown,
  storage: StorageLike | null = getBrowserStorage(),
): SaveResult {
  if (!storage) {
    return { ok: false, error: '浏览器未开放本地存储。' }
  }
  try {
    storage.setItem(key, JSON.stringify(value))
    return { ok: true, error: null }
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    if (name === 'QuotaExceededError') {
      return { ok: false, error: '浏览器存储空间不足，未能保存到本地。' }
    }
    return { ok: false, error: '浏览器禁止写入本地存储，未能保存到本地。' }
  }
}

export function saveLogs(logs: readonly PracticeLog[], storage?: StorageLike | null): SaveResult {
  return writeJson(STORAGE_KEYS.logs, logs, storage)
}

export function savePrefs(prefs: UserPrefs, storage?: StorageLike | null): SaveResult {
  return writeJson(STORAGE_KEYS.prefs, prefs, storage)
}

export function saveClearedUnsafeIds(ids: readonly string[], storage?: StorageLike | null): SaveResult {
  return writeJson(STORAGE_KEYS.clearedUnsafe, ids, storage)
}

export function clearAllLocalRecordsAndPrefs(storage: StorageLike | null = getBrowserStorage()): SaveResult {
  if (!storage) return { ok: true, error: null }
  try {
    storage.removeItem(STORAGE_KEYS.logs)
    storage.removeItem(STORAGE_KEYS.prefs)
    storage.removeItem(STORAGE_KEYS.clearedUnsafe)
    storage.removeItem(STORAGE_KEYS.offlineMeta)
    return { ok: true, error: null }
  } catch {
    return { ok: false, error: '清除本地数据时发生错误。' }
  }
}

export interface ExportBundle {
  app: 'xiayitang'
  schemaVersion: 1
  exportedAt: string
  logs: PracticeLog[]
  safetyRecovery: SafetyRecoveryRecord | null
  clearedUnsafeIds: string[]
}

export function buildExportBundle(
  logs: readonly PracticeLog[],
  safetyRecovery: SafetyRecoveryRecord | null,
  clearedUnsafeIds: readonly string[],
): ExportBundle {
  return {
    app: 'xiayitang',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    logs: [...logs],
    safetyRecovery,
    clearedUnsafeIds: [...clearedUnsafeIds],
  }
}

export interface ImportParseResult {
  ok: boolean
  error?: string
  bundle?: ExportBundle
  duplicateCount: number
  newCount: number
  conflictWarning?: string
}

export function parseImportBundle(
  rawJson: string,
  existingLogs: readonly PracticeLog[],
): ImportParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return { ok: false, error: '文件不是有效的 JSON 格式。', duplicateCount: 0, newCount: 0 }
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: '导出文件结构无效。', duplicateCount: 0, newCount: 0 }
  }

  const obj = parsed as Record<string, unknown>
  if (obj.app !== 'xiayitang' || !Array.isArray(obj.logs)) {
    return { ok: false, error: '这不是《下一趟》生成的练习记录备份文件。', duplicateCount: 0, newCount: 0 }
  }

  const validLogs = obj.logs.filter(isValidLog)
  if (validLogs.length === 0 && obj.logs.length > 0) {
    return { ok: false, error: '备份文件中没有可识别的练习记录。', duplicateCount: 0, newCount: 0 }
  }

  const existingIds = new Set(existingLogs.map((l) => l.id))
  const duplicateCount = validLogs.filter((l) => existingIds.has(l.id)).length
  const newCount = validLogs.length - duplicateCount

  const safetyRecovery =
    obj.safetyRecovery && typeof obj.safetyRecovery === 'object'
      ? (obj.safetyRecovery as SafetyRecoveryRecord)
      : null
  const clearedUnsafeIds = Array.isArray(obj.clearedUnsafeIds)
    ? obj.clearedUnsafeIds.filter((x): x is string => typeof x === 'string')
    : []

  const skippedCount = obj.logs.length - validLogs.length
  let conflictWarning: string | undefined
  if (duplicateCount > 0 && skippedCount > 0) {
    conflictWarning = `发现 ${duplicateCount} 条编号重复的记录（合并时将保留本机版本），另有 ${skippedCount} 条格式不完整记录将被跳过。`
  } else if (duplicateCount > 0) {
    conflictWarning = `发现 ${duplicateCount} 条与本机编号相同的记录：选择“合并导入”会保留本机已有记录并仅补充 ${newCount} 条新记录；选择“覆盖导入”会替换当前全部记录。`
  } else if (skippedCount > 0) {
    conflictWarning = `有 ${skippedCount} 条格式不完整的记录将被跳过。`
  }

  return {
    ok: true,
    bundle: {
      app: 'xiayitang',
      schemaVersion: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      logs: validLogs.sort((a, b) => b.timestamp - a.timestamp),
      safetyRecovery,
      clearedUnsafeIds,
    },
    duplicateCount,
    newCount,
    conflictWarning,
  }
}

export function mergeImportedLogs(
  existing: readonly PracticeLog[],
  imported: readonly PracticeLog[],
): PracticeLog[] {
  const byId = new Map<string, PracticeLog>()
  for (const log of imported) byId.set(log.id, log)
  for (const log of existing) byId.set(log.id, log) // preserve local on duplicate ID
  return [...byId.values()].sort((a, b) => b.timestamp - a.timestamp)
}

export interface OfflineMetaEntry {
  lessonId: LessonId
  version: string
  bytes: number
  savedAt: number
}

export function loadOfflineMeta(
  storage: StorageLike | null = getBrowserStorage(),
): Partial<Record<LessonId, OfflineMetaEntry>> {
  if (!storage) return {}
  try {
    const raw = storage.getItem(STORAGE_KEYS.offlineMeta)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Partial<Record<LessonId, OfflineMetaEntry>>) : {}
  } catch {
    return {}
  }
}

export function saveOfflineMeta(
  meta: Partial<Record<LessonId, OfflineMetaEntry>>,
  storage: StorageLike | null = getBrowserStorage(),
): SaveResult {
  return writeJson(STORAGE_KEYS.offlineMeta, meta, storage)
}
