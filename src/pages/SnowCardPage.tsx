import { useState } from 'react'
import { Icon } from '../components/Icons.tsx'
import { ALPINE_CODE_URL } from '../data/textbooks.ts'
import { formatLocalDate, getActiveCardOverride } from '../engine/recommender.ts'
import type {
  LessonCatalogItem,
  LessonId,
  LessonPack,
  OfflineLessonStatus,
  OnboardingState,
  PracticeLog,
  SafetyStatus,
} from '../types/domain.ts'

interface SnowCardPageProps {
  lesson: LessonPack | null
  catalogItem: LessonCatalogItem
  loading: boolean
  loadError: string | null
  latestLog: PracticeLog | null
  safety: SafetyStatus
  onboarding: OnboardingState
  offlineStatus: OfflineLessonStatus
  isOnline: boolean
  terrainChangedPending: boolean
  confirmedTerrainDate: string | undefined
  onConfirmTerrain: (lessonId: LessonId, dateStr: string) => void
  onToggleTerrainChanged: () => void
  onOpenLesson: (id: LessonId) => void
  onOpenReview: () => void
  onOpenSafetyResume: (id: LessonId) => void
  onOpenSaveOffline: (item: LessonCatalogItem) => void
  onBackHome: () => void
  onRetryLoad: () => void
}

export function SnowCardPage({
  lesson,
  catalogItem,
  loading,
  loadError,
  latestLog,
  safety,
  onboarding,
  offlineStatus,
  isOnline,
  terrainChangedPending,
  confirmedTerrainDate,
  onConfirmTerrain,
  onToggleTerrainChanged,
  onOpenLesson,
  onOpenReview,
  onOpenSafetyResume,
  onOpenSaveOffline,
  onBackHome,
  onRetryLoad,
}: SnowCardPageProps) {
  const [useBasePrompt, setUseBasePrompt] = useState(false)
  const [nowTs] = useState(() => Date.now())
  const today = formatLocalDate(nowTs)
  const isTerrainConfirmedToday = confirmedTerrainDate === today
  const withdrawn = Boolean(catalogItem.withdrawn || offlineStatus.withdrawn || lesson?.publish.withdrawn)
  const needsStopCaution = onboarding.canStop === 'no' || onboarding.canStop === 'unsure'
  const saved = offlineStatus.verified

  // Safety pause ALWAYS takes priority — cannot be bypassed by switching lessons, reloading, or going offline.
  if (safety.paused) {
    return (
      <section
        id="page-snow"
        className="wrap single"
        data-lesson={catalogItem.id}
        data-mode="paused"
        data-offline-saved={String(saved)}
        data-terrain-changed={String(terrainChangedPending)}
      >
        <div className="snow-toolbar">
          <nav className="trail" aria-label="当前位置">
            <button type="button" className="trail-btn" onClick={() => onOpenLesson(catalogItem.id)}>
              ← {catalogItem.shortTitle}
            </button>
          </nav>
        </div>

        <article className="card" id="snow-card-paused">
          <div className="snow-card-header is-paused">
            <span className="snow-card-eyebrow">已暂停</span>
            <h1>先暂停这项练习</h1>
            <svg className="snow-card-watermark" viewBox="0 0 142 224" aria-hidden="true">
              <path d="M18-8C145 11 145 85 71 112S-6 204 114 229" stroke="white" strokeWidth="32" fill="none" />
            </svg>
          </div>
          <div className="snow-card-body">
            <div>
              <div className="snow-field-title">暂停原因</div>
              <p className="snow-field-body">{safety.reason}</p>
            </div>
            <div>
              <div className="snow-field-title">现在怎么做</div>
              <p className="snow-field-body">
                找现场教练确认两侧能控制速度并安全停住，期间仍可看讲解与教材。
              </p>
            </div>
            <div className="snow-actions">
              <button
                type="button"
                id="snow-open-resume-btn"
                className="action danger"
                onClick={() => onOpenSafetyResume(catalogItem.id)}
              >
                <span>查看恢复条件</span>
                <Icon name="arrow" />
              </button>
              <button
                type="button"
                id="snow-pause-b4-preview-btn"
                className="action secondary"
                onClick={() => onOpenLesson('B4')}
              >
                <span>看钟摆停板预习</span>
                <Icon name="next" />
              </button>
            </div>
          </div>
        </article>

        <p className="safety-foot">
          停稳在上方可见、不挡道处再操作手机 ·{' '}
          <a href={ALPINE_CODE_URL} target="_blank" rel="noopener noreferrer">
            雪道安全守则 ↗
          </a>
        </p>
      </section>
    )
  }

  if (loading && !lesson) {
    return (
      <section
        id="page-snow"
        className="wrap single"
        data-lesson={catalogItem.id}
        data-mode="loading"
        data-offline-saved={String(saved)}
      >
        <div className="card offline-empty">
          <h1>{catalogItem.shortTitle}</h1>
          <p>正在加载雪场卡…</p>
        </div>
      </section>
    )
  }

  if (!lesson || loadError) {
    return (
      <section
        id="page-snow"
        className="wrap single"
        data-lesson={catalogItem.id}
        data-mode="unavailable"
        data-offline-saved={String(saved)}
      >
        <div className="snow-toolbar">
          <button type="button" className="trail-btn" onClick={onBackHome}>
            ← 首页
          </button>
          <span className="badge badge-warn">
            <Icon name="offline" />
            未离线
          </span>
        </div>
        <div className="card offline-empty" id="snow-offline-unavailable">
          <h1>{catalogItem.shortTitle}</h1>
          <p>{loadError ?? '联网打开并保存后即可离线使用雪场卡。'}</p>
          <div className="callout-warn">
            滑行前请确认处于熟悉、开阔、压过雪的缓坡，能随时控制速度并安全停住。
          </div>
          <div className="mgmt-buttons">
            <button type="button" className="action compact" onClick={onRetryLoad}>
              重新加载
            </button>
            <button type="button" className="action secondary compact" onClick={onBackHome}>
              返回首页
            </button>
          </div>
        </div>
      </section>
    )
  }

  const isCoachOnly = lesson.practiceMode === 'preview_and_coach'
  const cardMode = withdrawn ? 'withdrawn' : isCoachOnly ? 'coach-only' : 'standard'
  const cardData = useBasePrompt
    ? {
        mantra: lesson.snowCard.mantra,
        howTo: lesson.snowCard.howTo,
        checkQuestion: lesson.snowCard.checkQuestion,
        fromLog: null,
      }
    : getActiveCardOverride(lesson, latestLog, terrainChangedPending, nowTs)

  return (
    <section
      id="page-snow"
      className="wrap single"
      data-lesson={lesson.id}
      data-mode={cardMode}
      data-offline-saved={String(saved)}
      data-terrain-changed={String(terrainChangedPending)}
    >
      <div className="snow-toolbar">
        <nav className="trail" aria-label="当前位置">
          <button type="button" className="trail-btn" onClick={() => onOpenLesson(lesson.id)}>
            ← {lesson.shortTitle}
          </button>
        </nav>

        <div className="row row-wrap gap-xs">
          {saved ? (
            <span className="badge badge-ok" id="snow-offline-status">
              <Icon name="check" />
              已离线
            </span>
          ) : isOnline ? (
            <button
              type="button"
              id="snow-save-offline-chip"
              className="snow-toolbar-save"
              disabled={withdrawn}
              onClick={() => onOpenSaveOffline(catalogItem)}
            >
              <Icon name="download" />
              <span>离线保存</span>
            </button>
          ) : (
            <span className="badge badge-neutral" id="snow-offline-status">
              需联网
            </span>
          )}
        </div>
      </div>

      {withdrawn ? (
        <article className="card">
          <div className="snow-card-header is-paused">
            <span className="snow-card-eyebrow">已撤回</span>
            <h1>{lesson.shortTitle}</h1>
          </div>
          <div className="snow-card-body">
            <p className="snow-field-body">
              {lesson.publish.withdrawnReason ?? '该课程的上雪练习入口已停用，历史记录仍保留在复盘记录中。'}
            </p>
            <button type="button" className="action secondary center" onClick={onBackHome}>
              返回首页
            </button>
          </div>
        </article>
      ) : (
        <article className="card" id="snow-card-active">
          <div className={`snow-card-header${isCoachOnly ? ' is-coach' : ''}`}>
            {isCoachOnly && (
              <span className="snow-card-eyebrow">预习 · 教练指导</span>
            )}
            <h1 id="snow-card-mantra">{cardData.mantra}</h1>
            <svg className="snow-card-watermark" viewBox="0 0 142 224" aria-hidden="true">
              <path d="M18-8C145 11 145 85 71 112S-6 204 114 229" stroke="white" strokeWidth="32" fill="none" />
            </svg>
          </div>

          <div className="snow-card-body">
            {lesson.snowCard.coachNotice && (
              <div className="callout-info text-md">
                {lesson.snowCard.coachNotice}
              </div>
            )}

            {needsStopCaution && (
              <div className="callout-warn text-md">
                尚未确认能随时安全停住，请先在现场教练确认后再练。
                {lesson.id !== 'B4' && (
                  <div className="mt-xs">
                    <button
                      type="button"
                      id="snow-caution-b4-link"
                      className="link-btn"
                      onClick={() => onOpenLesson('B4')}
                    >
                      看钟摆停板预习 →
                    </button>
                  </div>
                )}
              </div>
            )}

            {cardData.fromLog && (
              <div className="from-log-note">
                <span>
                  按上次「<strong>{cardData.fromLog.resultLabel}</strong>」调整
                </span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setUseBasePrompt(true)}
                >
                  恢复基础提示
                </button>
              </div>
            )}

            {useBasePrompt && latestLog?.lessonId === lesson.id && latestLog.recommendation.nextCardMantra && (
              <div className="from-log-note">
                <span>当前为基础提示</span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setUseBasePrompt(false)}
                >
                  恢复上次重点
                </button>
              </div>
            )}

            <div>
              <div className="snow-field-title">适用条件</div>
              <p className="snow-field-body" id="snow-field-conditions">
                {lesson.snowCard.conditions}
              </p>
            </div>

            <div>
              <div className="snow-field-title">本趟重点</div>
              <p className="snow-field-body" id="snow-field-focus">
                {cardData.howTo}
              </p>
            </div>

            <div>
              <div className="snow-field-title">观察结果</div>
              <p className="snow-field-body" id="snow-field-check">
                {cardData.checkQuestion}
              </p>
            </div>

            <div className="snow-pause-box" id="snow-field-pause">
              <div className="snow-field-title">暂停条件</div>
              <p>{lesson.snowCard.pauseCondition}</p>
            </div>

            {!isTerrainConfirmedToday && (
              <label className="check-row snow-confirm-box" id="snow-terrain-confirm-row">
                <input
                  type="checkbox"
                  id="snow-terrain-confirm-checkbox"
                  checked={isTerrainConfirmedToday}
                  onChange={() => onConfirmTerrain(lesson.id, today)}
                />
                <span>确认当前是熟悉、开阔的缓坡，适合本课</span>
              </label>
            )}

            <div className="snow-actions">
              <button
                type="button"
                id="snow-record-btn"
                className="action"
                disabled={needsStopCaution && !isTerrainConfirmedToday}
                onClick={onOpenReview}
              >
                <span>停稳了，记一趟</span>
                <Icon name="arrow" />
              </button>

              <div className="snow-utility-row">
                <button
                  type="button"
                  id="snow-terrain-changed-btn"
                  className={`terrain-btn${terrainChangedPending ? ' is-marked' : ''}`}
                  aria-pressed={terrainChangedPending}
                  onClick={onToggleTerrainChanged}
                >
                  <Icon name="refresh" />
                  <span>
                    {terrainChangedPending ? '已标记换场地（重新计数）' : '换了场地'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </article>
      )}

      <p className="safety-foot">
        停稳在上方可见、不挡道处再操作手机 ·{' '}
        <a href={ALPINE_CODE_URL} target="_blank" rel="noopener noreferrer">
          雪道安全守则 ↗
        </a>
      </p>
    </section>
  )
}
