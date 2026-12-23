import { useCallback, useEffect, useMemo, useState } from 'react'
import { BUNDLED_CATALOG } from '../data/catalog.generated.ts'
import {
  clearAllLessonCaches,
  fetchLatestCatalog,
  reconcileOfflineLessons,
  removeLessonOffline,
  saveLessonOffline,
} from '../engine/offline.ts'
import {
  PUBLISHED_LESSON_IDS,
  type LessonCatalog,
  type LessonCatalogItem,
  type LessonId,
  type OfflineLessonStatus,
} from '../types/domain.ts'

function createInitialOfflineMap(catalog: LessonCatalog): Record<LessonId, OfflineLessonStatus> {
  const map = {} as Record<LessonId, OfflineLessonStatus>
  for (const item of catalog.lessons) {
    map[item.id] = {
      lessonId: item.id,
      verified: false,
      version: null,
      bytes: null,
      savedAt: null,
      updateAvailable: false,
      latestVersion: item.version,
      withdrawn: item.withdrawn,
      withdrawnReason: item.withdrawnReason,
    }
  }
  return map
}

interface UseOfflineStateOptions {
  onShowToast: (text: string, tone?: 'info' | 'warn') => void
  onConnectivityChange: () => void
  onMarkSaveLossNoticeSeen: () => void
}

export function useOfflineState({
  onShowToast,
  onConnectivityChange,
  onMarkSaveLossNoticeSeen,
}: UseOfflineStateOptions) {
  const [catalog, setCatalog] = useState<LessonCatalog>(BUNDLED_CATALOG)
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [offlineMap, setOfflineMap] = useState<Record<LessonId, OfflineLessonStatus>>(() =>
    createInitialOfflineMap(BUNDLED_CATALOG),
  )
  const [saveOfflineItem, setSaveOfflineItem] = useState<LessonCatalogItem | null>(null)
  const [savingOffline, setSavingOffline] = useState(false)
  const [saveOfflineError, setSaveOfflineError] = useState<string | null>(null)

  const refreshCatalogAndCache = useCallback(
    async (announce = false) => {
      const latestCatalog = await fetchLatestCatalog()
      setCatalog(latestCatalog)
      const reconciled = await reconcileOfflineLessons(latestCatalog)
      setOfflineMap(reconciled)
      if (announce) {
        const count = PUBLISHED_LESSON_IDS.filter((id) => reconciled[id]?.verified).length
        onShowToast(`已重新核对离线缓存：当前 ${count} 节课离线可用。`)
      }
    },
    [onShowToast],
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const latestCatalog = await fetchLatestCatalog()
      if (cancelled) return
      setCatalog(latestCatalog)
      const reconciled = await reconcileOfflineLessons(latestCatalog)
      if (cancelled) return
      setOfflineMap(reconciled)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true)
      void refreshCatalogAndCache(false)
      onConnectivityChange()
    }
    const onOffline = () => {
      setIsOnline(false)
      onConnectivityChange()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshCatalogAndCache(false)
      }
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refreshCatalogAndCache, onConnectivityChange])

  const openSaveOffline = useCallback((item: LessonCatalogItem) => {
    setSaveOfflineError(null)
    setSaveOfflineItem(item)
  }, [])

  const closeSaveOffline = useCallback(() => {
    if (!savingOffline) setSaveOfflineItem(null)
  }, [savingOffline])

  const handleConfirmSaveOffline = useCallback(
    async (item: LessonCatalogItem) => {
      setSavingOffline(true)
      setSaveOfflineError(null)
      const result = await saveLessonOffline(item.id, item)
      setSavingOffline(false)
      if (!result.ok || !result.status) {
        setSaveOfflineError(result.error ?? '离线保存失败。')
        return
      }
      setOfflineMap((prev) => ({ ...prev, [item.id]: result.status! }))
      onMarkSaveLossNoticeSeen()
      setSaveOfflineItem(null)
      onShowToast(`《${item.shortTitle}》已通过读回校验，现可离线打开。`)
    },
    [onMarkSaveLossNoticeSeen, onShowToast],
  )

  const handleRemoveOffline = useCallback(
    async (id: LessonId) => {
      await removeLessonOffline(id)
      const reconciled = await reconcileOfflineLessons(catalog)
      setOfflineMap(reconciled)
      onConnectivityChange()
      onShowToast(`已移除 ${id} 的离线缓存副本（练习记录未受影响）。`)
    },
    [catalog, onConnectivityChange, onShowToast],
  )

  const clearAndReconcileCaches = useCallback(async () => {
    await clearAllLessonCaches()
    const reconciled = await reconcileOfflineLessons(catalog)
    setOfflineMap(reconciled)
  }, [catalog])

  const catalogById = useMemo(
    () => new Map<LessonId, LessonCatalogItem>(catalog.lessons.map((l) => [l.id, l])),
    [catalog],
  )

  const savedLessonCount = useMemo(
    () => PUBLISHED_LESSON_IDS.filter((id) => offlineMap[id]?.verified).length,
    [offlineMap],
  )

  return {
    catalog,
    catalogById,
    isOnline,
    offlineMap,
    savedLessonCount,
    saveOfflineItem,
    savingOffline,
    saveOfflineError,
    refreshCatalogAndCache,
    openSaveOffline,
    closeSaveOffline,
    handleConfirmSaveOffline,
    handleRemoveOffline,
    clearAndReconcileCaches,
  }
}
