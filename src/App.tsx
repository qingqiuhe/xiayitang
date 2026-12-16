import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ConfirmClearModal } from './components/ConfirmClearModal.tsx'
import { Header } from './components/Header.tsx'
import { OnboardingModal } from './components/OnboardingModal.tsx'
import { ReferenceModal } from './components/ReferenceModal.tsx'
import { ReviewModal } from './components/ReviewModal.tsx'
import { SafetyResumeModal } from './components/SafetyResumeModal.tsx'
import { SaveOfflineModal } from './components/SaveOfflineModal.tsx'
import { Toast, type ToastMessage } from './components/Toast.tsx'
import { VideoModal, type LocalVideoSession } from './components/VideoModal.tsx'
import { BUNDLED_CATALOG } from './data/catalog.generated.ts'
import {
  clearAllLessonCaches,
  fetchLatestCatalog,
  loadLessonPack,
  reconcileOfflineLessons,
  removeLessonOffline,
  saveLessonOffline,
} from './engine/offline.ts'
import {
  computeSafetyStatus,
  evaluateAndCreateLog,
  generateSubmissionToken,
  getLatestLog,
} from './engine/recommender.ts'
import {
  clearAllLocalRecordsAndPrefs,
  createDefaultPrefs,
  loadAppState,
  mergeImportedLogs,
  saveClearedUnsafeIds,
  saveLogs,
  savePrefs,
  type ImportParseResult,
} from './engine/storage.ts'
import { HomePage } from './pages/HomePage.tsx'
import { LessonPage } from './pages/LessonPage.tsx'
import { LogPage } from './pages/LogPage.tsx'
import { SnowCardPage } from './pages/SnowCardPage.tsx'
import {
  PUBLISHED_LESSON_IDS,
  type LessonCatalog,
  type LessonCatalogItem,
  type LessonId,
  type LessonPack,
  type OfflineLessonStatus,
  type OnboardingLinkAnswer,
  type OnboardingStopAnswer,
  type PageRoute,
  type PracticeLog,
  type TextbookCode,
  type UserPrefs,
} from './types/domain.ts'

function isPublishedId(val: string | undefined): val is LessonId {
  return Boolean(val && (PUBLISHED_LESSON_IDS as readonly string[]).includes(val))
}

function parseHash(fallbackLesson: LessonId): { route: PageRoute; lessonId: LessonId } {
  if (typeof window === 'undefined') return { route: 'home', lessonId: fallbackLesson }
  const raw = window.location.hash.replace(/^#\/?/, '').trim()
  if (!raw) return { route: 'home', lessonId: fallbackLesson }
  const [seg, id] = raw.split('/')
  if (seg === 'learn') {
    return { route: 'learn', lessonId: isPublishedId(id) ? id : fallbackLesson }
  }
  if (seg === 'snow') {
    return { route: 'snow', lessonId: isPublishedId(id) ? id : fallbackLesson }
  }
  if (seg === 'log') {
    return { route: 'log', lessonId: fallbackLesson }
  }
  return { route: 'home', lessonId: fallbackLesson }
}

function buildHash(route: PageRoute, lessonId: LessonId): string {
  if (route === 'home') return '#/'
  if (route === 'log') return '#/log'
  return `#/${route}/${lessonId}`
}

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

export function App() {
  const initialState = useMemo(() => loadAppState(), [])

  const [catalog, setCatalog] = useState<LessonCatalog>(BUNDLED_CATALOG)
  const [logs, setLogs] = useState<PracticeLog[]>(initialState.logs)
  const [prefs, setPrefs] = useState<UserPrefs>(initialState.prefs)
  const [clearedUnsafeIds, setClearedUnsafeIds] = useState<string[]>(initialState.clearedUnsafeIds)
  const [storageWritable, setStorageWritable] = useState<boolean>(initialState.storageWritable)
  const [storageError, setStorageError] = useState<string | null>(initialState.storageError)
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [offlineMap, setOfflineMap] = useState<Record<LessonId, OfflineLessonStatus>>(() =>
    createInitialOfflineMap(BUNDLED_CATALOG),
  )

  const initialNav = useMemo(
    () => parseHash(initialState.prefs.lastLessonId),
    [initialState.prefs.lastLessonId],
  )
  const [route, setRoute] = useState<PageRoute>(initialNav.route)
  const [activeLessonId, setActiveLessonId] = useState<LessonId>(initialNav.lessonId)

  // Loaded lesson pack for learn/snow views (not blindly cached in memory when offline)
  const [loadedLesson, setLoadedLesson] = useState<LessonPack | null>(null)
  const [lessonLoading, setLessonLoading] = useState(false)
  const [lessonLoadError, setLessonLoadError] = useState<string | null>(null)
  const [lessonLoadSource, setLessonLoadSource] = useState<'network' | 'cache' | null>(null)
  const [loadNonce, setLoadNonce] = useState(0)

  // Modals & transient UI state
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(
    () => !initialState.prefs.onboarding.completed && initialNav.route === 'home',
  )
  const [videoOpen, setVideoOpen] = useState(false)
  const [refIndexOpen, setRefIndexOpen] = useState<number | null>(null)
  const [pendingRefIndex, setPendingRefIndex] = useState<number | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewToken, setReviewToken] = useState('')
  const [safetyResumeLessonId, setSafetyResumeLessonId] = useState<LessonId | null>(null)
  const [saveOfflineItem, setSaveOfflineItem] = useState<LessonCatalogItem | null>(null)
  const [savingOffline, setSavingOffline] = useState(false)
  const [saveOfflineError, setSaveOfflineError] = useState<string | null>(null)
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)

  // Personal local media object URLs (session-only, never uploaded)
  const [videoSession, setVideoSession] = useState<LocalVideoSession | null>(null)
  const [localPdfUrls, setLocalPdfUrls] = useState<
    Partial<Record<TextbookCode, { url: string; filename: string }>>
  >({})

  const toastSeq = useRef(1)
  const showToast = useCallback(
    (text: string, tone: 'info' | 'warn' = 'info', action?: { label: string; onAction: () => void }) => {
      toastSeq.current += 1
      setToast({
        id: toastSeq.current,
        text,
        tone,
        actionLabel: action?.label,
        onAction: action?.onAction,
      })
    },
    [],
  )

  // Revoke object URLs on unmount
  const videoUrlRef = useRef<string | null>(null)
  const pdfUrlsRef = useRef<string[]>([])
  useEffect(() => {
    videoUrlRef.current = videoSession?.url ?? null
  }, [videoSession])
  useEffect(() => {
    pdfUrlsRef.current = Object.values(localPdfUrls).map((v) => v.url)
  }, [localPdfUrls])
  useEffect(
    () => () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current)
      for (const u of pdfUrlsRef.current) URL.revokeObjectURL(u)
    },
    [],
  )

  const safety = useMemo(
    () => computeSafetyStatus(logs, prefs.safetyRecovery, clearedUnsafeIds),
    [logs, prefs.safetyRecovery, clearedUnsafeIds],
  )
  const latestLog = useMemo(() => getLatestLog(logs), [logs])

  const catalogById = useMemo(
    () => new Map<LessonId, LessonCatalogItem>(catalog.lessons.map((l) => [l.id, l])),
    [catalog],
  )
  const activeCatalogItem = catalogById.get(activeLessonId) ?? catalog.lessons[0]

  const prefsRef = useRef<UserPrefs>(prefs)

  const persistPrefs = useCallback((nextOrUpdater: UserPrefs | ((prev: UserPrefs) => UserPrefs)) => {
    const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(prefsRef.current) : nextOrUpdater
    prefsRef.current = next
    setPrefs(next)
    const res = savePrefs(next)
    if (!res.ok) {
      setStorageWritable(false)
      setStorageError(res.error)
    } else {
      setStorageWritable(true)
      setStorageError(null)
    }
    return res
  }, [])

  const persistLogs = useCallback((next: PracticeLog[]) => {
    setLogs(next)
    const res = saveLogs(next)
    if (!res.ok) {
      setStorageWritable(false)
      setStorageError(res.error)
    } else {
      setStorageWritable(true)
      setStorageError(null)
    }
    return res
  }, [])

  const persistClearedUnsafe = useCallback((next: string[]) => {
    setClearedUnsafeIds(next)
    const res = saveClearedUnsafeIds(next)
    if (!res.ok) {
      setStorageWritable(false)
      setStorageError(res.error)
    }
    return res
  }, [])

  // Reconcile offline caches and fetch latest catalog on mount / reconnect / tab focus
  const refreshCatalogAndCache = useCallback(async (announce = false) => {
    const latestCatalog = await fetchLatestCatalog()
    setCatalog(latestCatalog)
    const reconciled = await reconcileOfflineLessons(latestCatalog)
    setOfflineMap(reconciled)
    if (announce) {
      const count = PUBLISHED_LESSON_IDS.filter((id) => reconciled[id]?.verified).length
      showToast(`已重新核对离线缓存：当前 ${count} 节课离线可用。`)
    }
  }, [showToast])

  useEffect(() => {
    void refreshCatalogAndCache(false)
    if (initialState.recoveredFromCorruption) {
      showToast('检测到部分损坏的本地记录，已自动跳过无效项。', 'warn')
    }
  }, [refreshCatalogAndCache, initialState.recoveredFromCorruption, showToast])

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true)
      void refreshCatalogAndCache(false)
      setLoadNonce((n) => n + 1)
    }
    const onOffline = () => {
      setIsOnline(false)
      setLoadNonce((n) => n + 1)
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
  }, [refreshCatalogAndCache])

  // Sync hash changes (browser back/forward or manual hash edits)
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash(prefs.lastLessonId)
      setRoute(parsed.route)
      setActiveLessonId(parsed.lessonId)
      setVideoOpen(false)
      setRefIndexOpen(null)
      setReviewOpen(false)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [prefs.lastLessonId])

  // Load lesson JSON pack whenever entering learn/snow or connectivity changes
  useEffect(() => {
    if (route !== 'learn' && route !== 'snow') return
    let cancelled = false
    setLessonLoading(true)
    setLessonLoadError(null)

    loadLessonPack(activeLessonId, isOnline).then((res) => {
      if (cancelled) return
      setLessonLoading(false)
      if (res.status === 'ok') {
        setLoadedLesson(res.lesson)
        setLessonLoadSource(res.source)
        setLessonLoadError(null)
      } else {
        setLoadedLesson(null)
        setLessonLoadSource(null)
        setLessonLoadError(res.reason)
      }
    })

    return () => {
      cancelled = true
    }
  }, [route, activeLessonId, isOnline, loadNonce])

  // Open pending reference modal once the target lesson finishes loading
  useEffect(() => {
    if (
      pendingRefIndex !== null &&
      route === 'learn' &&
      loadedLesson &&
      loadedLesson.id === activeLessonId
    ) {
      if (loadedLesson.references[pendingRefIndex]) {
        setRefIndexOpen(pendingRefIndex)
      }
      setPendingRefIndex(null)
    }
  }, [pendingRefIndex, route, loadedLesson, activeLessonId])

  // Update document title for SEO & accessibility
  useEffect(() => {
    if (route === 'home') {
      document.title = '下一趟 · 单板练习册'
    } else if (route === 'learn') {
      document.title = `${activeCatalogItem.shortTitle} · 动作拆解 · 下一趟`
    } else if (route === 'snow') {
      document.title = `${activeCatalogItem.shortTitle} · 雪场卡 · 下一趟`
    } else {
      document.title = '复盘记录 · 下一趟'
    }
  }, [route, activeCatalogItem.shortTitle])

  const navigate = useCallback(
    (nextRoute: PageRoute, nextLessonId?: LessonId) => {
      const targetLesson = nextLessonId ?? activeLessonId
      setVideoOpen(false)
      setRefIndexOpen(null)
      setReviewOpen(false)
      setRoute(nextRoute)
      if (targetLesson !== activeLessonId) {
        setActiveLessonId(targetLesson)
      }
      if ((nextRoute === 'learn' || nextRoute === 'snow') && targetLesson !== prefs.lastLessonId) {
        persistPrefs({ ...prefs, lastLessonId: targetLesson })
      }
      const nextHash = buildHash(nextRoute, targetLesson)
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    },
    [activeLessonId, prefs, persistPrefs],
  )

  const handleOpenLesson = useCallback(
    (id: LessonId, openRef?: number) => {
      if (typeof openRef === 'number') {
        setPendingRefIndex(openRef)
      } else {
        setPendingRefIndex(null)
      }
      navigate('learn', id)
    },
    [navigate],
  )

  const handleOpenSnow = useCallback(
    (id: LessonId) => {
      navigate('snow', id)
    },
    [navigate],
  )

  const handlePhaseChange = useCallback(
    (index: number) => {
      persistPrefs((prev) => ({
        ...prev,
        lastPhaseByLesson: {
          ...prev.lastPhaseByLesson,
          [activeLessonId]: index,
        },
      }))
    },
    [activeLessonId, persistPrefs],
  )

  const handleOnboardingComplete = (canStop: OnboardingStopAnswer, canLinkTurns: OnboardingLinkAnswer) => {
    setOnboardingOpen(false)
    persistPrefs({
      ...prefs,
      onboarding: {
        completed: true,
        canStop,
        canLinkTurns,
        updatedAt: Date.now(),
      },
    })
  }

  const handleOnboardingSkip = () => {
    setOnboardingOpen(false)
    if (!prefs.onboarding.completed) {
      persistPrefs({
        ...prefs,
        onboarding: {
          completed: true,
          canStop: 'skipped',
          canLinkTurns: 'skipped',
          updatedAt: Date.now(),
        },
      })
    }
  }

  const handleOpenReview = () => {
    if (safety.paused) return
    if (!loadedLesson || loadedLesson.id !== activeLessonId) return
    setReviewToken(generateSubmissionToken())
    setReviewOpen(true)
  }

  const handlePickResult = (resultId: string, token: string) => {
    if (!loadedLesson || loadedLesson.id !== activeLessonId) return
    if (safety.paused) {
      setReviewOpen(false)
      return
    }
    const created = evaluateAndCreateLog({
      lesson: loadedLesson,
      resultId,
      existingLogs: logs,
      terrainChanged: prefs.terrainChangedPending,
      submissionToken: token,
    })
    setReviewOpen(false)
    if (!created) return // duplicate rapid click ignored

    const nextLogs = [created, ...logs]
    const logsRes = persistLogs(nextLogs)

    const nextPrefs: UserPrefs = {
      ...prefs,
      terrainChangedPending: false,
      declinedTargetLogId: null,
      lastLessonId: loadedLesson.id,
    }
    persistPrefs(nextPrefs)

    navigate('log')

    if (!logsRes.ok) {
      showToast('本地存储写入失败：本次建议仅当前页面可见，离开后可能丢失。', 'warn')
    } else if (created.resultKind === 'unsafe') {
      showToast('已记录“没把握随时停住”，已暂停所有上雪推荐。', 'warn')
    } else if (!prefs.hasSeenSaveLossNotice && nextLogs.length === 1) {
      persistPrefs({ ...nextPrefs, hasSeenSaveLossNotice: true })
      showToast('已记录到本机浏览器。清理存储或换设备可能丢失，可在下方导出备份。')
    } else {
      showToast('已记录本趟观察，并生成下一趟建议。')
    }
  }

  const handleUndoLatest = () => {
    if (logs.length === 0) return
    const [removed, ...rest] = logs
    const res = persistLogs(rest)

    // If the undone entry was referenced by safetyRecovery, drop that stale recovery pointer
    let nextPrefs = prefs
    if (prefs.safetyRecovery?.afterLogId === removed.id) {
      nextPrefs = { ...nextPrefs, safetyRecovery: null }
    }
    if (prefs.declinedTargetLogId === removed.id) {
      nextPrefs = { ...nextPrefs, declinedTargetLogId: null }
    }
    if (removed.terrainChanged) {
      nextPrefs = { ...nextPrefs, terrainChangedPending: true }
    }
    if (nextPrefs !== prefs) {
      persistPrefs(nextPrefs)
    }

    if (!res.ok) {
      showToast('撤销未能写入本地存储，刷新后可能恢复旧状态。', 'warn')
    } else {
      showToast('已撤销刚才一趟，并恢复上一条有效建议与计数。')
    }
  }

  const handleConfirmSafetyResume = (lessonId: LessonId) => {
    const trigger = safety.triggerLog
    setSafetyResumeLessonId(null)
    if (!trigger) return
    const record = {
      at: Date.now(),
      afterLogId: trigger.id,
      confirmedTerrain: true,
      confirmedStop: true,
      confirmedPrereqs: true,
      lessonId,
    }
    const nextCleared = clearedUnsafeIds.includes(trigger.id)
      ? clearedUnsafeIds
      : [...clearedUnsafeIds, trigger.id]
    persistClearedUnsafe(nextCleared)
    const res = persistPrefs({
      ...prefs,
      safetyRecovery: record,
      terrainChangedPending: false,
    })
    if (!res.ok) {
      showToast('恢复确认未能写入本地存储，刷新后将重新显示暂停状态。', 'warn')
    } else {
      showToast('已确认恢复条件。请在安全缓坡上谨慎滑行。')
    }
  }

  const handleConfirmTerrain = (lessonId: LessonId, dateStr: string) => {
    persistPrefs({
      ...prefs,
      confirmedTerrainLessons: {
        ...prefs.confirmedTerrainLessons,
        [lessonId]: dateStr,
      },
    })
  }

  const handleToggleTerrainChanged = () => {
    const next = !prefs.terrainChangedPending
    const nextConfirmed = { ...prefs.confirmedTerrainLessons }
    if (next) {
      delete nextConfirmed[activeLessonId]
    }
    persistPrefs({
      ...prefs,
      terrainChangedPending: next,
      confirmedTerrainLessons: nextConfirmed,
    })
    showToast(next ? '已标记“换了场地”：本趟复盘将重新计数。' : '已取消“换了场地”标记。')
  }

  const handleDeclineProgression = (logId: string, stayLessonId: LessonId) => {
    persistPrefs({ ...prefs, declinedTargetLogId: logId })
    navigate('snow', stayLessonId)
    showToast('好的，先留在当前课继续巩固。')
  }

  const handleOpenSaveOffline = (item: LessonCatalogItem) => {
    setSaveOfflineError(null)
    setSaveOfflineItem(item)
  }

  const handleConfirmSaveOffline = async (item: LessonCatalogItem) => {
    setSavingOffline(true)
    setSaveOfflineError(null)
    const result = await saveLessonOffline(item.id, item)
    setSavingOffline(false)
    if (!result.ok || !result.status) {
      setSaveOfflineError(result.error ?? '离线保存失败。')
      return
    }
    setOfflineMap((prev) => ({ ...prev, [item.id]: result.status! }))
    if (!prefs.hasSeenSaveLossNotice) {
      persistPrefs({ ...prefs, hasSeenSaveLossNotice: true })
    }
    setSaveOfflineItem(null)
    showToast(`《${item.shortTitle}》已通过读回校验，现可离线打开。`)
  }

  const handleRemoveOffline = async (id: LessonId) => {
    await removeLessonOffline(id)
    const reconciled = await reconcileOfflineLessons(catalog)
    setOfflineMap(reconciled)
    setLoadNonce((n) => n + 1)
    showToast(`已移除 ${id} 的离线缓存副本（练习记录未受影响）。`)
  }

  const handleImportLogs = (
    mode: 'merge' | 'replace',
    bundle: NonNullable<ImportParseResult['bundle']>,
  ) => {
    const nextLogs = mode === 'replace' ? [...bundle.logs] : mergeImportedLogs(logs, bundle.logs)
    const nextCleared =
      mode === 'replace'
        ? [...bundle.clearedUnsafeIds]
        : [...new Set([...clearedUnsafeIds, ...bundle.clearedUnsafeIds])]
    const nextRecovery =
      mode === 'replace' ? bundle.safetyRecovery : (prefs.safetyRecovery ?? bundle.safetyRecovery)

    const res = persistLogs(nextLogs)
    persistClearedUnsafe(nextCleared)
    persistPrefs({ ...prefs, safetyRecovery: nextRecovery })
    if (!res.ok) {
      showToast('导入未能写入本地存储，刷新后可能丢失。', 'warn')
    } else {
      showToast(`已${mode === 'replace' ? '覆盖' : '合并'}导入，当前共 ${nextLogs.length} 条记录。`)
    }
  }

  const handleConfirmClearAll = async () => {
    setClearModalOpen(false)
    clearAllLocalRecordsAndPrefs()
    await clearAllLessonCaches()
    const freshPrefs = createDefaultPrefs()
    prefsRef.current = freshPrefs
    setLogs([])
    setClearedUnsafeIds([])
    setPrefs(freshPrefs)
    setLoadedLesson(null)
    const reconciled = await reconcileOfflineLessons(catalog)
    setOfflineMap(reconciled)
    setRoute('home')
    setActiveLessonId('D2')
    window.location.hash = '#/'
    setOnboardingOpen(true)
    showToast('已清除本机全部记录、偏好与离线缓存，已回到首次使用状态。')
  }

  const handleSelectLocalVideo = (file: File) => {
    if (videoSession?.url) URL.revokeObjectURL(videoSession.url)
    const url = URL.createObjectURL(file)
    setVideoSession({ url, filename: file.name, duration: null })
  }

  const handleSelectLocalPdf = (code: TextbookCode, file: File) => {
    setLocalPdfUrls((prev) => {
      const old = prev[code]
      if (old) URL.revokeObjectURL(old.url)
      return { ...prev, [code]: { url: URL.createObjectURL(file), filename: file.name } }
    })
    showToast(`已在本机载入 ${code} PDF（仅当前会话本机查看，不上传）。`)
  }

  const currentLessonMatches = loadedLesson && loadedLesson.id === activeLessonId ? loadedLesson : null
  const currentPhaseIndex =
    prefs.lastPhaseByLesson[activeLessonId] ??
    currentLessonMatches?.diagram.defaultPhase ??
    0
  const savedLessonCount = PUBLISHED_LESSON_IDS.filter((id) => offlineMap[id]?.verified).length
  const resumeTargetItem =
    (safetyResumeLessonId ? catalogById.get(safetyResumeLessonId) : null) ?? activeCatalogItem

  return (
    <>
      <a href="#main-content" className="skip-link">
        跳到主要内容
      </a>

      <Header
        route={route}
        onNavigate={(r) => navigate(r)}
        isOnline={isOnline}
        isPaused={safety.paused}
      />

      {!storageWritable && (
        <div className="storage-banner" role="status" id="global-storage-banner">
          <div className="wrap">
            <strong>提示：</strong>
            {storageError ?? '当前浏览器禁止写入本地存储。'} 你的复盘记录仅在当前页面有效，离开或刷新后可能丢失。
          </div>
        </div>
      )}

      <main id="main-content" className="site-main" tabIndex={-1}>
        {route === 'home' && (
          <HomePage
            catalog={catalog}
            logs={logs}
            safety={safety}
            safetyRecovery={prefs.safetyRecovery}
            onboarding={prefs.onboarding}
            declinedTargetLogId={prefs.declinedTargetLogId}
            offlineMap={offlineMap}
            isOnline={isOnline}
            onOpenLesson={handleOpenLesson}
            onOpenSnow={handleOpenSnow}
            onOpenSafetyResume={(id) => setSafetyResumeLessonId(id)}
            onOpenOnboarding={() => setOnboardingOpen(true)}
            onOpenLog={() => navigate('log')}
          />
        )}

        {route === 'learn' && (
          <LessonPage
            lesson={currentLessonMatches}
            catalogItem={activeCatalogItem}
            loading={lessonLoading}
            loadError={lessonLoadError}
            loadSource={lessonLoadSource}
            phaseIndex={currentPhaseIndex}
            onPhaseChange={handlePhaseChange}
            offlineStatus={offlineMap[activeLessonId]}
            isOnline={isOnline}
            safety={safety}
            videoSession={videoSession}
            onBackHome={() => navigate('home')}
            onOpenLesson={handleOpenLesson}
            onOpenSnow={handleOpenSnow}
            onOpenVideo={() => setVideoOpen(true)}
            onOpenReference={(idx) => setRefIndexOpen(idx)}
            onOpenSaveOffline={handleOpenSaveOffline}
            onRetryLoad={() => setLoadNonce((n) => n + 1)}
          />
        )}

        {route === 'snow' && (
          <SnowCardPage
            key={activeLessonId}
            lesson={currentLessonMatches}
            catalogItem={activeCatalogItem}
            loading={lessonLoading}
            loadError={lessonLoadError}
            latestLog={latestLog}
            safety={safety}
            onboarding={prefs.onboarding}
            offlineStatus={offlineMap[activeLessonId]}
            isOnline={isOnline}
            terrainChangedPending={prefs.terrainChangedPending}
            confirmedTerrainDate={prefs.confirmedTerrainLessons[activeLessonId]}
            onConfirmTerrain={handleConfirmTerrain}
            onToggleTerrainChanged={handleToggleTerrainChanged}
            onOpenLesson={handleOpenLesson}
            onOpenReview={handleOpenReview}
            onOpenSafetyResume={(id) => setSafetyResumeLessonId(id)}
            onOpenSaveOffline={handleOpenSaveOffline}
            onBackHome={() => navigate('home')}
            onRetryLoad={() => setLoadNonce((n) => n + 1)}
          />
        )}

        {route === 'log' && (
          <LogPage
            catalog={catalog}
            logs={logs}
            safety={safety}
            safetyRecovery={prefs.safetyRecovery}
            clearedUnsafeIds={clearedUnsafeIds}
            declinedTargetLogId={prefs.declinedTargetLogId}
            offlineMap={offlineMap}
            isOnline={isOnline}
            storageWritable={storageWritable}
            storageError={storageError}
            onUndoLatest={handleUndoLatest}
            onDeclineProgression={handleDeclineProgression}
            onOpenLesson={handleOpenLesson}
            onOpenSnow={handleOpenSnow}
            onOpenSafetyResume={(id) => setSafetyResumeLessonId(id)}
            onOpenSaveOffline={handleOpenSaveOffline}
            onRemoveOffline={(id) => void handleRemoveOffline(id)}
            onReconcileOffline={() => void refreshCatalogAndCache(true)}
            onImportLogs={handleImportLogs}
            onOpenClearModal={() => setClearModalOpen(true)}
          />
        )}
      </main>

      <OnboardingModal
        open={onboardingOpen}
        onComplete={handleOnboardingComplete}
        onSkip={handleOnboardingSkip}
      />

      <VideoModal
        open={videoOpen}
        clip={currentLessonMatches?.video ?? null}
        videoSession={videoSession}
        onSelectLocalVideo={handleSelectLocalVideo}
        onUpdateDuration={(duration) =>
          setVideoSession((prev) => (prev ? { ...prev, duration } : prev))
        }
        onClose={() => setVideoOpen(false)}
      />

      <ReferenceModal
        open={refIndexOpen !== null}
        reference={
          refIndexOpen !== null && currentLessonMatches
            ? (currentLessonMatches.references[refIndexOpen] ?? null)
            : null
        }
        isOnline={isOnline}
        localPdfUrls={localPdfUrls}
        onSelectLocalPdf={handleSelectLocalPdf}
        onClose={() => setRefIndexOpen(null)}
      />

      <ReviewModal
        open={reviewOpen}
        lesson={currentLessonMatches}
        submissionToken={reviewToken}
        terrainChangedPending={prefs.terrainChangedPending}
        onPickResult={handlePickResult}
        onClose={() => setReviewOpen(false)}
      />

      <SafetyResumeModal
        open={safetyResumeLessonId !== null && safety.paused}
        safety={safety}
        targetLesson={resumeTargetItem}
        onConfirmResume={handleConfirmSafetyResume}
        onClose={() => setSafetyResumeLessonId(null)}
      />

      <SaveOfflineModal
        open={saveOfflineItem !== null}
        item={saveOfflineItem}
        currentStatus={saveOfflineItem ? offlineMap[saveOfflineItem.id] : undefined}
        saving={savingOffline}
        error={saveOfflineError}
        hasSeenLossNotice={prefs.hasSeenSaveLossNotice}
        onConfirmSave={(item) => void handleConfirmSaveOffline(item)}
        onClose={() => {
          if (!savingOffline) setSaveOfflineItem(null)
        }}
      />

      <ConfirmClearModal
        open={clearModalOpen}
        logCount={logs.length}
        savedLessonCount={savedLessonCount}
        onConfirmClear={() => void handleConfirmClearAll()}
        onClose={() => setClearModalOpen(false)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </>
  )
}

export default App
