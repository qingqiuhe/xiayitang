import { describe, expect, it } from 'vitest'
import { LESSON_MAP } from '../src/data/lessons.ts'
import { evaluateAndCreateLog } from '../src/engine/recommender.ts'
import {
  buildExportBundle,
  clearAllLocalRecordsAndPrefs,
  createDefaultPrefs,
  loadAppState,
  mergeImportedLogs,
  parseImportBundle,
  probeStorage,
  saveLogs,
  savePrefs,
  STORAGE_KEYS,
  type StorageLike,
} from '../src/engine/storage.ts'

class MemoryStorage implements StorageLike {
  data = new Map<string, string>()
  failSet: Error | null = null
  failGet: Error | null = null
  getItem(key: string): string | null {
    if (this.failGet) throw this.failGet
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    if (this.failSet) throw this.failSet
    this.data.set(key, value)
  }
  removeItem(key: string): void {
    this.data.delete(key)
  }
}

describe('T09 · Storage resilience, export/import, and clear', () => {
  it('detects blocked storage and never falsely reports save success', () => {
    const blocked = new MemoryStorage()
    blocked.failSet = new DOMException('Blocked', 'SecurityError')

    const probe = probeStorage(blocked)
    expect(probe.writable).toBe(false)

    const loaded = loadAppState(blocked)
    expect(loaded.storageWritable).toBe(false)
    expect(loaded.storageError).toBeTruthy()

    const saveRes = saveLogs([], blocked)
    expect(saveRes.ok).toBe(false)
    expect(saveRes.error).toBeTruthy()
  })

  it('detects QuotaExceededError on write', () => {
    const full = new MemoryStorage()
    full.failSet = new DOMException('Full', 'QuotaExceededError')
    const res = savePrefs(createDefaultPrefs(), full)
    expect(res.ok).toBe(false)
    expect(res.error).toContain('空间不足')
  })

  it('recovers gracefully from corrupt JSON', () => {
    const store = new MemoryStorage()
    store.data.set(STORAGE_KEYS.logs, '{bad json')
    const loaded = loadAppState(store)
    expect(loaded.logs).toEqual([])
    expect(loaded.recoveredFromCorruption).toBe(true)
  })

  it('clears all records and prefs back to first-use onboarding state', () => {
    const store = new MemoryStorage()
    const log = evaluateAndCreateLog({
      lesson: LESSON_MAP.D2,
      resultId: 'stable',
      existingLogs: [],
      terrainChanged: false,
      submissionToken: 'tok-1',
    })!
    expect(saveLogs([log], store).ok).toBe(true)
    const prefs = createDefaultPrefs()
    prefs.onboarding.completed = true
    prefs.onboarding.canStop = 'yes'
    expect(savePrefs(prefs, store).ok).toBe(true)

    clearAllLocalRecordsAndPrefs(store)
    const reloaded = loadAppState(store)
    expect(reloaded.logs).toHaveLength(0)
    expect(reloaded.prefs.onboarding.completed).toBe(false)
    expect(reloaded.prefs.onboarding.canStop).toBeNull()
  })

  it('exports and parses backup bundles with duplicate conflict detection', () => {
    const log1 = evaluateAndCreateLog({
      lesson: LESSON_MAP.D2,
      resultId: 'stable',
      existingLogs: [],
      terrainChanged: false,
      submissionToken: 'tok-1',
      timestamp: 1700000000000,
    })!
    const log2 = evaluateAndCreateLog({
      lesson: LESSON_MAP.D2,
      resultId: 'heel_faster',
      existingLogs: [log1],
      terrainChanged: false,
      submissionToken: 'tok-2',
      timestamp: 1700001000000,
    })!

    const json = JSON.stringify(buildExportBundle([log2, log1], null, []))
    const parsed = parseImportBundle(json, [log1])
    expect(parsed.ok).toBe(true)
    expect(parsed.duplicateCount).toBe(1)
    expect(parsed.newCount).toBe(1)
    expect(parsed.conflictWarning).toBeTruthy()

    const merged = mergeImportedLogs([log1], parsed.bundle!.logs)
    expect(merged).toHaveLength(2)
    expect(merged[0].id).toBe(log2.id)

    expect(parseImportBundle('{"app":"other"}', []).ok).toBe(false)
    expect(parseImportBundle('not-json', []).ok).toBe(false)
  })
})
