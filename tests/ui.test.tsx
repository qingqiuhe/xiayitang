// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Header } from '../src/components/Header.tsx'
import { OnboardingModal } from '../src/components/OnboardingModal.tsx'
import { ReviewModal } from '../src/components/ReviewModal.tsx'
import { BUNDLED_CATALOG } from '../src/data/catalog.generated.ts'
import { lessonB4 } from '../src/data/lessons/b4.ts'
import { lessonD2 } from '../src/data/lessons/d2.ts'
import { lessonE6 } from '../src/data/lessons/e6.ts'
import { ALPINE_CODE_URL } from '../src/data/textbooks.ts'
import { computeSafetyStatus, evaluateAndCreateLog } from '../src/engine/recommender.ts'
import { createDefaultPrefs } from '../src/engine/storage.ts'
import { HomePage } from '../src/pages/HomePage.tsx'
import { LogPage } from '../src/pages/LogPage.tsx'
import { SnowCardPage } from '../src/pages/SnowCardPage.tsx'
import { PUBLISHED_LESSON_IDS, type LessonId, type OfflineLessonStatus, type PracticeLog } from '../src/types/domain.ts'

function createOfflineMap(savedIds: LessonId[] = []): Record<LessonId, OfflineLessonStatus> {
  const map = {} as Record<LessonId, OfflineLessonStatus>
  for (const item of BUNDLED_CATALOG.lessons) {
    const saved = savedIds.includes(item.id)
    map[item.id] = {
      lessonId: item.id,
      verified: saved,
      version: saved ? item.version : null,
      bytes: saved ? item.bytes : null,
      savedAt: saved ? Date.now() : null,
      updateAvailable: false,
      latestVersion: item.version,
      withdrawn: item.withdrawn,
      withdrawnReason: item.withdrawnReason,
    }
  }
  return map
}

function setInputValue(el: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('UI refactor invariants and DOM contract', () => {
  let container: HTMLDivElement
  let root: Root

  beforeAll(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal = function showModal() {
        this.open = true
      }
      HTMLDialogElement.prototype.close = function close() {
        this.open = false
      }
    }
    window.scrollTo = () => {}
  })

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  const render = (node: ReactElement) => {
    act(() => {
      root.render(node)
    })
  }

  it('Header omits brand tagline and exposes online/paused state attributes', () => {
    render(<Header route="home" onNavigate={() => {}} isOnline={false} isPaused />)
    const header = container.querySelector('.site-header')
    expect(header?.getAttribute('data-online')).toBe('false')
    expect(header?.getAttribute('data-paused')).toBe('true')
    expect(container.querySelector('.brand-sub')).toBeNull()
    expect(container.querySelector('#header-pause-badge')).not.toBeNull()
    expect(container.querySelector('#header-offline-badge')).not.toBeNull()
  })

  it('HomePage trims clutter, keeps 24 clickable lessons, filters by stage, live-searches, and handles safety pause', () => {
    const prefs = createDefaultPrefs()
    const offlineMap = createOfflineMap(['D2'])
    const normalSafety = computeSafetyStatus([], null, [])

    render(
      <HomePage
        catalog={BUNDLED_CATALOG}
        logs={[]}
        safety={normalSafety}
        safetyRecovery={null}
        onboarding={prefs.onboarding}
        declinedTargetLogId={null}
        offlineMap={offlineMap}
        isOnline
        onOpenLesson={() => {}}
        onOpenSnow={() => {}}
        onOpenSafetyResume={() => {}}
        onOpenOnboarding={() => {}}
        onOpenLog={() => {}}
      />,
    )

    expect(container.querySelector('.home-lead')).toBeNull()
    expect(container.querySelector('#problem-search-submit')).toBeNull()
    expect(container.querySelector('.lesson-item-foot')).toBeNull()
    const cards = container.querySelectorAll('#home-directory-section .lesson-item')
    expect(cards.length).toBe(24)
    expect(cards.length).toBe(PUBLISHED_LESSON_IDS.length)
    expect(container.querySelector('#home-directory-section')?.getAttribute('data-stage-filter')).toBe('ALL')
    expect(container.querySelector('#lesson-card-D2')?.getAttribute('data-offline-saved')).toBe('true')

    const stageEBtn = container.querySelector('#stage-filter-E') as HTMLButtonElement
    act(() => {
      stageEBtn.click()
    })
    expect(container.querySelector('#home-directory-section')?.getAttribute('data-stage-filter')).toBe('E')
    expect(container.querySelectorAll('#home-directory-section .lesson-item').length).toBe(6)

    const stageAllBtn = container.querySelector('#stage-filter-ALL') as HTMLButtonElement
    act(() => {
      stageAllBtn.click()
    })
    expect(container.querySelector('#home-directory-section')?.getAttribute('data-stage-filter')).toBe('ALL')
    expect(container.querySelectorAll('#home-directory-section .lesson-item').length).toBe(24)

    const input = container.querySelector('#problem-search-input') as HTMLInputElement
    act(() => {
      setInputValue(input, '后刃有点快')
    })
    expect(container.querySelector('#page-home')?.getAttribute('data-query-state')).toBe('matched')
    expect(container.querySelector('#problem-search-results #lesson-card-D2')).not.toBeNull()

    act(() => {
      setInputValue(input, '完全未收录的描述词XYZ')
    })
    expect(container.querySelector('#page-home')?.getAttribute('data-query-state')).toBe('unknown')
    expect(container.querySelectorAll('.stage-fallback-list .stage-opt').length).toBe(5)

    const unsafeRule = lessonD2.rules.find((r) => r.kind === 'unsafe')!
    const unsafeLog = evaluateAndCreateLog({
      lesson: lessonD2,
      resultId: unsafeRule.id,
      existingLogs: [],
      terrainChanged: false,
      submissionToken: 'tok-unsafe-1',
    })!
    const pausedSafety = computeSafetyStatus([unsafeLog], null, [])

    render(
      <HomePage
        catalog={BUNDLED_CATALOG}
        logs={[unsafeLog]}
        safety={pausedSafety}
        safetyRecovery={null}
        onboarding={prefs.onboarding}
        declinedTargetLogId={null}
        offlineMap={offlineMap}
        isOnline
        onOpenLesson={() => {}}
        onOpenSnow={() => {}}
        onOpenSafetyResume={() => {}}
        onOpenOnboarding={() => {}}
        onOpenLog={() => {}}
      />,
    )
    const banner = container.querySelector('#home-pause-banner')
    expect(banner).not.toBeNull()
    expect(banner?.querySelector('.badge-danger')).toBeNull()
    expect(container.querySelector('#page-home')?.getAttribute('data-paused')).toBe('true')
  })

  it('SnowCardPage keeps core fields, drops standard eyebrow and duplicate buttons, and reflects modes', () => {
    const prefs = createDefaultPrefs()
    const d2Catalog = BUNDLED_CATALOG.lessons.find((l) => l.id === 'D2')!
    const b4Catalog = BUNDLED_CATALOG.lessons.find((l) => l.id === 'B4')!
    const normalSafety = computeSafetyStatus([], null, [])

    render(
      <SnowCardPage
        lesson={lessonD2}
        catalogItem={d2Catalog}
        loading={false}
        loadError={null}
        latestLog={null}
        safety={normalSafety}
        onboarding={prefs.onboarding}
        offlineStatus={createOfflineMap(['D2']).D2}
        isOnline
        terrainChangedPending={false}
        confirmedTerrainDate={undefined}
        onConfirmTerrain={() => {}}
        onToggleTerrainChanged={() => {}}
        onOpenLesson={() => {}}
        onOpenReview={() => {}}
        onOpenSafetyResume={() => {}}
        onOpenSaveOffline={() => {}}
        onBackHome={() => {}}
        onRetryLoad={() => {}}
      />,
    )

    expect(container.querySelector('#page-snow')?.getAttribute('data-mode')).toBe('standard')
    expect(container.querySelector('.snow-card-eyebrow')).toBeNull()
    expect(container.querySelector('#snow-save-offline-btn')).toBeNull()
    expect(container.querySelector('#snow-field-conditions')?.textContent).toBeTruthy()
    expect(container.querySelector('#snow-field-focus')?.textContent).toBeTruthy()
    expect(container.querySelector('#snow-field-check')?.textContent).toBeTruthy()
    expect(container.querySelector('#snow-field-pause')?.textContent).toBeTruthy()
    expect(container.querySelector(`a[href="${ALPINE_CODE_URL}"]`)).not.toBeNull()

    render(
      <SnowCardPage
        lesson={lessonB4}
        catalogItem={b4Catalog}
        loading={false}
        loadError={null}
        latestLog={null}
        safety={normalSafety}
        onboarding={prefs.onboarding}
        offlineStatus={createOfflineMap().B4}
        isOnline
        terrainChangedPending={false}
        confirmedTerrainDate={undefined}
        onConfirmTerrain={() => {}}
        onToggleTerrainChanged={() => {}}
        onOpenLesson={() => {}}
        onOpenReview={() => {}}
        onOpenSafetyResume={() => {}}
        onOpenSaveOffline={() => {}}
        onBackHome={() => {}}
        onRetryLoad={() => {}}
      />,
    )
    expect(container.querySelector('#page-snow')?.getAttribute('data-mode')).toBe('coach-only')
    expect(container.querySelector('.snow-card-eyebrow')?.textContent).toContain('预习')

    const unsafeRule = lessonD2.rules.find((r) => r.kind === 'unsafe')!
    const unsafeLog = evaluateAndCreateLog({
      lesson: lessonD2,
      resultId: unsafeRule.id,
      existingLogs: [],
      terrainChanged: false,
      submissionToken: 'tok-unsafe-2',
    })!
    const pausedSafety = computeSafetyStatus([unsafeLog], null, [])

    render(
      <SnowCardPage
        lesson={lessonD2}
        catalogItem={d2Catalog}
        loading={false}
        loadError={null}
        latestLog={unsafeLog}
        safety={pausedSafety}
        onboarding={prefs.onboarding}
        offlineStatus={createOfflineMap(['D2']).D2}
        isOnline
        terrainChangedPending={false}
        confirmedTerrainDate={undefined}
        onConfirmTerrain={() => {}}
        onToggleTerrainChanged={() => {}}
        onOpenLesson={() => {}}
        onOpenReview={() => {}}
        onOpenSafetyResume={() => {}}
        onOpenSaveOffline={() => {}}
        onBackHome={() => {}}
        onRetryLoad={() => {}}
      />,
    )
    expect(container.querySelector('#page-snow')?.getAttribute('data-mode')).toBe('paused')
    expect(container.querySelectorAll('#snow-card-paused .snow-pause-box').length).toBe(0)
  })

  it('OnboardingModal and ReviewModal stay mounted on close and preserve unsafe sublabel', () => {
    const onComplete = vi.fn()
    const onPick = vi.fn()

    render(<OnboardingModal open onComplete={onComplete} onSkip={() => {}} />)
    const onboardDialog = container.querySelector('#onboarding-modal') as HTMLDialogElement
    expect(onboardDialog.open).toBe(true)
    expect(onboardDialog.querySelector('h2')?.textContent).toContain('能随时安全停住吗')

    render(<ReviewModal open lesson={lessonD2} submissionToken="t1" terrainChangedPending={false} onPickResult={onPick} onClose={() => {}} />)
    const reviewDialog = container.querySelector('#review-modal') as HTMLDialogElement
    expect(reviewDialog.open).toBe(true)
    const unsafeRule = lessonD2.rules.find((r) => r.kind === 'unsafe')!
    const unsafeBtn = container.querySelector(`#review-pick-${unsafeRule.id}`)
    expect(unsafeBtn?.querySelector('.pick-btn-sub')?.textContent).toBeTruthy()

    render(<ReviewModal open={false} lesson={null} submissionToken="t1" terrainChangedPending={false} onPickResult={onPick} onClose={() => {}} />)
    const closedDialog = container.querySelector('#review-modal') as HTMLDialogElement
    expect(closedDialog).not.toBeNull()
    expect(closedDialog.open).toBe(false)
  })

  it('LogPage hides filters for single log, uses flat rec-meta, and shows DataManagementPanel', () => {
    const rule = lessonD2.rules.find((r) => r.kind !== 'unsafe')!
    const log1 = evaluateAndCreateLog({
      lesson: lessonD2,
      resultId: rule.id,
      existingLogs: [],
      terrainChanged: false,
      submissionToken: 'tok-1',
    }) as PracticeLog
    const log2 = evaluateAndCreateLog({
      lesson: lessonD2,
      resultId: rule.id,
      existingLogs: [log1],
      terrainChanged: false,
      submissionToken: 'tok-2',
    }) as PracticeLog

    const normalSafety = computeSafetyStatus([log1], null, [])

    render(
      <LogPage
        catalog={BUNDLED_CATALOG}
        logs={[log1]}
        safety={normalSafety}
        safetyRecovery={null}
        clearedUnsafeIds={[]}
        declinedTargetLogId={null}
        offlineMap={createOfflineMap(['D2'])}
        isOnline
        storageWritable
        storageError={null}
        onUndoLatest={() => {}}
        onDeclineProgression={() => {}}
        onOpenLesson={() => {}}
        onOpenSnow={() => {}}
        onOpenSafetyResume={() => {}}
        onOpenSaveOffline={() => {}}
        onRemoveOffline={() => {}}
        onReconcileOffline={() => {}}
        onImportLogs={() => {}}
        onOpenClearModal={() => {}}
      />,
    )

    expect(container.querySelector('.trail')).toBeNull()
    expect(container.querySelector('.result-reason-box')).toBeNull()
    expect(container.querySelector('.rec-meta')).not.toBeNull()
    expect(container.querySelector('#log-filter-lesson')).toBeNull()
    expect(container.querySelector('#log-data-mgmt')).not.toBeNull()

    expect(container.querySelector('#log-data-mgmt')?.textContent).toContain('/ 24 课')

    render(
      <LogPage
        catalog={BUNDLED_CATALOG}
        logs={[log2, log1]}
        safety={computeSafetyStatus([log2, log1], null, [])}
        safetyRecovery={null}
        clearedUnsafeIds={[]}
        declinedTargetLogId={null}
        offlineMap={createOfflineMap(['D2'])}
        isOnline
        storageWritable
        storageError={null}
        onUndoLatest={() => {}}
        onDeclineProgression={() => {}}
        onOpenLesson={() => {}}
        onOpenSnow={() => {}}
        onOpenSafetyResume={() => {}}
        onOpenSaveOffline={() => {}}
        onRemoveOffline={() => {}}
        onReconcileOffline={() => {}}
        onImportLogs={() => {}}
        onOpenClearModal={() => {}}
      />,
    )
    expect(container.querySelector('#log-filter-lesson')).not.toBeNull()
  })

  it('SnowCardPage displays E6 standalone switch prerequisite coachNotice', () => {
    const prefs = createDefaultPrefs()
    const e6Catalog = BUNDLED_CATALOG.lessons.find((l) => l.id === 'E6')!
    const normalSafety = computeSafetyStatus([], null, [])

    render(
      <SnowCardPage
        lesson={lessonE6}
        catalogItem={e6Catalog}
        loading={false}
        loadError={null}
        latestLog={null}
        safety={normalSafety}
        onboarding={prefs.onboarding}
        offlineStatus={createOfflineMap().E6}
        isOnline
        terrainChangedPending={false}
        confirmedTerrainDate={undefined}
        onConfirmTerrain={() => {}}
        onToggleTerrainChanged={() => {}}
        onOpenLesson={() => {}}
        onOpenReview={() => {}}
        onOpenSafetyResume={() => {}}
        onOpenSaveOffline={() => {}}
        onBackHome={() => {}}
        onRetryLoad={() => {}}
      />,
    )

    expect(container.querySelector('#page-snow')?.getAttribute('data-mode')).toBe('standard')
    expect(container.querySelector('#snow-card-active .callout-info')?.textContent).toContain('独立前置条件')
  })
})
