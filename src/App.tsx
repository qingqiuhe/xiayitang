import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ConfirmClearModal } from './components/ConfirmClearModal.tsx'
import { ExplainerModal } from './components/ExplainerModal.tsx'
import { Header } from './components/Header.tsx'
import { OnboardingModal } from './components/OnboardingModal.tsx'
import { ReferenceModal } from './components/ReferenceModal.tsx'
import { ReviewModal } from './components/ReviewModal.tsx'
import { SafetyResumeModal } from './components/SafetyResumeModal.tsx'
import { SaveOfflineModal } from './components/SaveOfflineModal.tsx'
import { Toast, type ToastMessage } from './components/Toast.tsx'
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
import { useHashRoute } from './hooks/useHashRoute.ts'
import { useLessonPack } from './hooks/useLessonPack.ts'
import { useOfflineState } from './hooks/useOfflineState.ts'
import { HomePage } from './pages/HomePage.tsx'
import { LessonPage } from './pages/LessonPage.tsx'
import { LogPage } from './pages/LogPage.tsx'
import { SnowCardPage } from './pages/SnowCardPage.tsx'
import type {
  LessonId,
  OnboardingLinkAnswer,
  OnboardingStopAnswer,
  PageRoute,
  PracticeLog,
  UserPrefs,
} from './types/domain.ts'

export function App() {
  const initialState = useMemo(() => loadAppState(), [])

  const [logs, setLogs] = useState<PracticeLog[]>(initialState.logs)
  const [prefs, setPrefs] = useState<UserPrefs>(initialState.prefs)
  const [clearedUnsafeIds, setClearedUnsafeIds] = useState<string[]>(initialState.clearedUnsafeIds)
  const [storageWritable, setStorageWritable] = useState<boolean>(initialState.storageWritable)
  const [storageError, setStorageError] = useState<string | null>(initialState.storageError)
  const [loadNonce, setLoadNonce] = useState(0)

  const [explainerOpen, setExplainerOpen] = useState(false)
  const [refIndexOpen, setRefIndexOpen] = useState<number | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewToken, setReviewToken] = useState('')
  const [safetyResumeLessonId, setSafetyResumeLessonId] = useState<LessonId | null>(null)
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(() =>
    initialState.recoveredFromCorruption
      ? { id: 1, text: '检测到部分损坏的本地记录，已自动跳过无效项。', tone: 'warn' }
      : null,
  )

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

  const pendingRefIndexRef = useRef<number | null>(null)
  const handleHashNavigate = useCallback(
    (parsed: { route: PageRoute; lessonId: LessonId; refIndex: number | null }) => {
      pendingRefIndexRef.current = parsed.refIndex
      setExplainerOpen(false)
      setRefIndexOpen(null)
      setReviewOpen(false)
    },
    [],
  )

  const { initialRoute, initialRefIndex, route, activeLessonId, syncHash } = useHashRoute(
    prefs.lastLessonId,
    handleHashNavigate,
  )

  // Seed pendingRefIndex once for deep-links like #/learn/D2?ref=1
  const seededInitialRef = useRef(false)
  useEffect(() => {
    if (!seededInitialRef.current) {
      seededInitialRef.current = true
      if (initialRefIndex !== null) {
        pendingRefIndexRef.current = initialRefIndex
      }
    }
  }, [initialRefIndex])

  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(
    () => !initialState.prefs.onboarding.completed && initialRoute === 'home',
  )

  const retryLoad = useCallback(() => {
    setLoadNonce((n) => n + 1)
  }, [])

  const markSaveLossNoticeSeen = useCallback(() => {
    if (!prefsRef.current.hasSeenSaveLossNotice) {
      persistPrefs((prev) => ({ ...prev, hasSeenSaveLossNotice: true }))
    }
  }, [persistPrefs])

  const {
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
  } = useOfflineState({
    onShowToast: showToast,
    onConnectivityChange: retryLoad,
    onMarkSaveLossNoticeSeen: markSaveLossNoticeSeen,
  })

  const {
    loadedLesson,
    lessonLoading,
    lessonLoadError,
    lessonLoadSource,
    resetLoadState,
  } = useLessonPack({
    route,
    activeLessonId,
    isOnline,
    loadNonce,
    pendingRefIndexRef,
    onResolveRefIndex: setRefIndexOpen,
  })

  const safety = useMemo(
    () => computeSafetyStatus(logs, prefs.safetyRecovery, clearedUnsafeIds),
    [logs, prefs.safetyRecovery, clearedUnsafeIds],
  )
  const latestLog = useMemo(() => getLatestLog(logs), [logs])
  const activeCatalogItem = catalogById.get(activeLessonId) ?? catalog.lessons[0]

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
      setExplainerOpen(false)
      setRefIndexOpen(null)
      setReviewOpen(false)
      syncHash(nextRoute, targetLesson)
      if ((nextRoute === 'learn' || nextRoute === 'snow') && targetLesson !== prefsRef.current.lastLessonId) {
        persistPrefs((prev) => ({ ...prev, lastLessonId: targetLesson }))
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    },
    [activeLessonId, syncHash, persistPrefs],
  )

  const handleOpenLesson = useCallback(
    (id: LessonId, openRef?: number) => {
      pendingRefIndexRef.current = typeof openRef === 'number' ? openRef : null
      navigate('learn', id)
      if (
        typeof openRef === 'number' &&
        route === 'learn' &&
        activeLessonId === id &&
        loadedLesson?.id === id
      ) {
        pendingRefIndexRef.current = null
        if (loadedLesson.references[openRef]) {
          setRefIndexOpen(openRef)
        }
      }
    },
    [navigate, route, activeLessonId, loadedLesson],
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
    persistPrefs((prev) => ({
      ...prev,
      onboarding: {
        completed: true,
        canStop,
        canLinkTurns,
        updatedAt: Date.now(),
      },
    }))
  }

  const handleOnboardingSkip = () => {
    setOnboardingOpen(false)
    if (!prefsRef.current.onboarding.completed) {
      persistPrefs((prev) => ({
        ...prev,
        onboarding: {
          completed: true,
          canStop: 'skipped',
          canLinkTurns: 'skipped',
          updatedAt: Date.now(),
        },
      }))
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
    if (!created) return

    const nextLogs = [created, ...logs]
    const logsRes = persistLogs(nextLogs)

    const shouldShowNotice = !prefs.hasSeenSaveLossNotice && nextLogs.length === 1 && created.resultKind !== 'unsafe'
    persistPrefs((prev) => ({
      ...prev,
      terrainChangedPending: false,
      declinedTargetLogId: null,
      lastLessonId: loadedLesson.id,
      ...(shouldShowNotice ? { hasSeenSaveLossNotice: true } : {}),
    }))

    navigate('log')

    if (!logsRes.ok) {
      showToast('本地存储写入失败：本次建议仅当前页面可见，离开后可能丢失。', 'warn')
    } else if (created.resultKind === 'unsafe') {
      showToast('已记录“没把握随时停住”，已暂停所有上雪推荐。', 'warn')
    } else if (shouldShowNotice) {
      showToast('已记录到本机浏览器。清理存储或换设备可能丢失，可在下方导出备份。')
    } else {
      showToast('已记录本趟观察，并生成下一趟建议。')
    }
  }

  const handleUndoLatest = () => {
    if (logs.length === 0) return
    const [removed, ...rest] = logs
    const res = persistLogs(rest)

    const patch: Partial<UserPrefs> = {}
    if (prefs.safetyRecovery?.afterLogId === removed.id) patch.safetyRecovery = null
    if (prefs.declinedTargetLogId === removed.id) patch.declinedTargetLogId = null
    if (removed.terrainChanged) patch.terrainChangedPending = true
    if (Object.keys(patch).length > 0) {
      persistPrefs((prev) => ({ ...prev, ...patch }))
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
    const res = persistPrefs((prev) => ({
      ...prev,
      safetyRecovery: record,
      terrainChangedPending: false,
    }))
    if (!res.ok) {
      showToast('恢复确认未能写入本地存储，刷新后将重新显示暂停状态。', 'warn')
    } else {
      showToast('已确认恢复条件。请在安全缓坡上谨慎滑行。')
    }
  }

  const handleConfirmTerrain = (lessonId: LessonId, dateStr: string) => {
    persistPrefs((prev) => ({
      ...prev,
      confirmedTerrainLessons: {
        ...prev.confirmedTerrainLessons,
        [lessonId]: dateStr,
      },
    }))
  }

  const handleToggleTerrainChanged = () => {
    const next = !prefs.terrainChangedPending
    persistPrefs((prev) => {
      const nextConfirmed = { ...prev.confirmedTerrainLessons }
      if (next) delete nextConfirmed[activeLessonId]
      return {
        ...prev,
        terrainChangedPending: next,
        confirmedTerrainLessons: nextConfirmed,
      }
    })
    showToast(next ? '已标记“换了场地”：本趟复盘将重新计数。' : '已取消“换了场地”标记。')
  }

  const handleDeclineProgression = (logId: string, stayLessonId: LessonId) => {
    persistPrefs((prev) => ({ ...prev, declinedTargetLogId: logId }))
    navigate('snow', stayLessonId)
    showToast('好的，先留在当前课继续巩固。')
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
      mode === 'replace'
        ? bundle.safetyRecovery
        : !prefs.safetyRecovery
          ? bundle.safetyRecovery
          : !bundle.safetyRecovery
            ? prefs.safetyRecovery
            : bundle.safetyRecovery.at >= prefs.safetyRecovery.at
              ? bundle.safetyRecovery
              : prefs.safetyRecovery

    const res = persistLogs(nextLogs)
    persistClearedUnsafe(nextCleared)
    persistPrefs((prev) => ({ ...prev, safetyRecovery: nextRecovery }))
    if (!res.ok) {
      showToast('导入未能写入本地存储，刷新后可能丢失。', 'warn')
    } else {
      showToast(`已${mode === 'replace' ? '覆盖' : '合并'}导入，当前共 ${nextLogs.length} 条记录。`)
    }
  }

  const handleConfirmClearAll = async () => {
    setClearModalOpen(false)
    clearAllLocalRecordsAndPrefs()
    const freshPrefs = createDefaultPrefs()
    prefsRef.current = freshPrefs
    setLogs([])
    setClearedUnsafeIds([])
    setPrefs(freshPrefs)
    resetLoadState()
    await clearAndReconcileCaches()
    syncHash('home', 'D2')
    setOnboardingOpen(true)
    showToast('已清除本机全部记录、偏好与离线缓存，已回到首次使用状态。')
  }

  const currentLessonMatches = loadedLesson && loadedLesson.id === activeLessonId ? loadedLesson : null
  const currentPhaseIndex =
    prefs.lastPhaseByLesson[activeLessonId] ??
    currentLessonMatches?.diagram.defaultPhase ??
    0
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
            {storageError ?? '当前浏览器禁止写入本地存储。'} 复盘记录仅在当前页面有效。
          </div>
        </div>
      )}

      <main
        id="main-content"
        className="site-main"
        tabIndex={-1}
        data-route={route}
        data-lesson={activeLessonId}
        data-online={String(isOnline)}
        data-paused={String(safety.paused)}
      >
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
            fallbackShortTitle={
              currentLessonMatches?.fallbackLessonId
                ? catalogById.get(currentLessonMatches.fallbackLessonId)?.shortTitle
                : undefined
            }
            loading={lessonLoading}
            loadError={lessonLoadError}
            loadSource={lessonLoadSource}
            phaseIndex={currentPhaseIndex}
            onPhaseChange={handlePhaseChange}
            offlineStatus={offlineMap[activeLessonId]}
            isOnline={isOnline}
            safety={safety}
            onBackHome={() => navigate('home')}
            onOpenLesson={handleOpenLesson}
            onOpenSnow={handleOpenSnow}
            onOpenExplainer={() => setExplainerOpen(true)}
            onOpenReference={(idx) => setRefIndexOpen(idx)}
            onOpenSaveOffline={openSaveOffline}
            onRetryLoad={retryLoad}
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
            onOpenSaveOffline={openSaveOffline}
            onBackHome={() => navigate('home')}
            onRetryLoad={retryLoad}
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
            onOpenSaveOffline={openSaveOffline}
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

      <ExplainerModal
        open={explainerOpen}
        lessonId={activeLessonId}
        diagram={currentLessonMatches?.diagram ?? null}
        explainer={currentLessonMatches?.explainer ?? null}
        onClose={() => setExplainerOpen(false)}
      />

      <ReferenceModal
        open={refIndexOpen !== null}
        reference={
          refIndexOpen !== null && currentLessonMatches
            ? (currentLessonMatches.references[refIndexOpen] ?? null)
            : null
        }
        isOnline={isOnline}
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
        isOnline={isOnline}
        saving={savingOffline}
        error={saveOfflineError}
        hasSeenLossNotice={prefs.hasSeenSaveLossNotice}
        onConfirmSave={(item) => void handleConfirmSaveOffline(item)}
        onClose={closeSaveOffline}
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
