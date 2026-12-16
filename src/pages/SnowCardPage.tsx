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

  // Safety pause ALWAYS takes priority over everything — cannot be bypassed by switching lessons, refreshing, or going offline!
  if (safety.paused) {
    return (
      <section id="page-snow" className="wrap single">
        <div className="snow-toolbar">
          <div className="trail">
            <Icon name="slope" />
            <span>雪场卡</span>
            <span className="trail-slash">/</span>
            <span className="trail-muted">{catalogItem.shortTitle}</span>
          </div>
          <span className="badge badge-danger">
            <Icon name="shield" />
            已暂停上雪练习
          </span>
        </div>

        <article className="card" id="snow-card-paused">
          <div className="snow-card-header is-paused">
            <span className="snow-card-eyebrow">先停下来</span>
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
                请找现场教练确认两侧都能控制速度并安全停住。暂停条件对所有上雪卡生效，换课、刷新或断网都不能绕开。
              </p>
            </div>
            <div className="snow-pause-box">
              没有把握安全停住时，先别继续练。期间仍可查看动作拆解、教材依据和“钟摆与定点停板”预习。
            </div>
            <div className="stack-sm">
              <button
                type="button"
                id="snow-open-resume-btn"
                className="action danger"
                onClick={() => onOpenSafetyResume(catalogItem.id)}
              >
                <span>查看恢复练习的条件</span>
                <Icon name="arrow" />
              </button>
              <button
                type="button"
                id="snow-pause-b4-preview-btn"
                className="action secondary"
                onClick={() => onOpenLesson('B4')}
              >
                <span>先看“钟摆与定点停板”预习</span>
                <Icon name="next" />
              </button>
              {catalogItem.id !== 'B4' && (
                <button
                  type="button"
                  className="action outline center"
                  onClick={() => onOpenLesson(catalogItem.id)}
                >
                  回看《{catalogItem.shortTitle}》路线图与教材
                </button>
              )}
            </div>
          </div>
        </article>

        <p className="safety-foot">
          只在上方能看见、又不挡道的地方停稳后再操作手机。
          <a href={ALPINE_CODE_URL} target="_blank" rel="noopener noreferrer">
            {' '}雪道安全守则 ↗
          </a>
        </p>
      </section>
    )
  }

  if (loading && !lesson) {
    return (
      <section id="page-snow" className="wrap single">
        <div className="card offline-empty">
          <h1>{catalogItem.shortTitle}</h1>
          <p>正在加载雪场卡…</p>
        </div>
      </section>
    )
  }

  if (!lesson || loadError) {
    return (
      <section id="page-snow" className="wrap single">
        <div className="snow-toolbar">
          <div className="trail">
            <button type="button" className="trail-btn" onClick={onBackHome}>
              <Icon name="slope" />
              <span>首页</span>
            </button>
            <span className="trail-slash">/</span>
            <span className="trail-muted">{catalogItem.shortTitle}</span>
          </div>
          <span className="badge badge-warn">
            <Icon name="offline" />
            未离线保存
          </span>
        </div>
        <div className="card offline-empty" id="snow-offline-unavailable">
          <h1>{catalogItem.shortTitle}</h1>
          <p>{loadError ?? '这节课尚未离线保存，当前无法在离线状态下打开雪场卡。请联网后先点击“保存到雪场卡”。'}</p>
          <div className="callout-warn">
            安全提示：无论是否打开练习卡，滑行前请确认在熟悉、开阔的缓坡，能随时控制速度并安全停住。
          </div>
          <div className="mgmt-buttons">
            <button type="button" className="action compact" onClick={onRetryLoad}>
              重新尝试加载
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
  const cardData = useBasePrompt
    ? {
        mantra: lesson.snowCard.mantra,
        howTo: lesson.snowCard.howTo,
        checkQuestion: lesson.snowCard.checkQuestion,
        fromLog: null,
      }
    : getActiveCardOverride(lesson, latestLog, terrainChangedPending, nowTs)

  const saved = offlineStatus.verified

  return (
    <section id="page-snow" className="wrap single">
      <div className="snow-toolbar">
        <nav className="trail" aria-label="当前位置">
          <button type="button" className="trail-btn" onClick={() => onOpenLesson(lesson.id)}>
            <Icon name="slope" />
            <span>雪场卡</span>
          </button>
          <span className="trail-slash">/</span>
          <span className="trail-muted">{lesson.shortTitle}</span>
        </nav>

        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {saved ? (
            <span className="badge badge-ok" id="snow-offline-status">
              <Icon name="check" />
              已离线保存
            </span>
          ) : (
            <button
              type="button"
              id="snow-save-offline-chip"
              className="badge badge-neutral"
              style={{ minHeight: 36, padding: '6px 12px', cursor: isOnline ? 'pointer' : 'default' }}
              disabled={!isOnline || withdrawn}
              onClick={() => onOpenSaveOffline(catalogItem)}
            >
              <Icon name="download" />
              {isOnline ? '保存到雪场卡' : '未离线保存'}
            </button>
          )}
        </div>
      </div>

      {withdrawn ? (
        <article className="card">
          <div className="snow-card-header is-paused">
            <span className="snow-card-eyebrow">课程已撤回</span>
            <h1>{lesson.shortTitle}</h1>
          </div>
          <div className="snow-card-body">
            <p className="snow-field-body">
              {lesson.publish.withdrawnReason ?? '该课程的上雪练习入口已停用。你的历史练习记录仍完整保存在“复盘记录”中。'}
            </p>
            <button type="button" className="action secondary center" onClick={onBackHome}>
              返回首页
            </button>
          </div>
        </article>
      ) : (
        <article className="card" id="snow-card-active">
          <div className={`snow-card-header${isCoachOnly ? ' is-coach' : ''}`}>
            <span className="snow-card-eyebrow">{lesson.snowCard.eyebrow}</span>
            <h1 id="snow-card-mantra">{cardData.mantra}</h1>
            <svg className="snow-card-watermark" viewBox="0 0 142 224" aria-hidden="true">
              <path d="M18-8C145 11 145 85 71 112S-6 204 114 229" stroke="white" strokeWidth="32" fill="none" />
            </svg>
          </div>

          <div className="snow-card-body">
            {lesson.snowCard.coachNotice && (
              <div className="callout-info" style={{ fontSize: 15 }}>
                <strong>练习说明：</strong>
                {lesson.snowCard.coachNotice}
              </div>
            )}

            {needsStopCaution && (
              <div className="callout-warn" style={{ fontSize: 15 }}>
                <strong>安全提醒：</strong>
                你此前选择“还不能”或“不确定”能否安全停住。请先在现场教练确认能随时停住后再进行本项练习，当前建议仅作预习参考。
                {lesson.id !== 'B4' && (
                  <div style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      id="snow-caution-b4-link"
                      className="link-btn"
                      style={{ minHeight: 36, fontSize: 14 }}
                      onClick={() => onOpenLesson('B4')}
                    >
                      先看《钟摆与定点停板》预习 →
                    </button>
                  </div>
                )}
              </div>
            )}

            {cardData.fromLog && (
              <div className="from-log-note">
                <span>
                  已按上次复盘（<strong>{cardData.fromLog.resultLabel}</strong>）调整本趟重点
                </span>
                <button
                  type="button"
                  className="link-btn"
                  style={{ minHeight: 36, fontSize: 14 }}
                  onClick={() => setUseBasePrompt(true)}
                >
                  切回基础提示
                </button>
              </div>
            )}

            {useBasePrompt && latestLog?.lessonId === lesson.id && latestLog.recommendation.nextCardMantra && (
              <div className="from-log-note">
                <span>当前显示基础提示</span>
                <button
                  type="button"
                  className="link-btn"
                  style={{ minHeight: 36, fontSize: 14 }}
                  onClick={() => setUseBasePrompt(false)}
                >
                  恢复上次建议重点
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
              <label className="check-row" id="snow-terrain-confirm-row">
                <input
                  type="checkbox"
                  id="snow-terrain-confirm-checkbox"
                  checked={isTerrainConfirmedToday}
                  onChange={() => onConfirmTerrain(lesson.id, today)}
                />
                <span>
                  我已确认当前场地适合本课（熟悉、开放、压过雪的缓坡），且符合上述适用条件。
                </span>
              </label>
            )}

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
                  {terrainChangedPending ? '已标记换了场地（将重新计数）' : '换了场地'}
                </span>
              </button>

              {!saved && isOnline && (
                <button
                  type="button"
                  id="snow-save-offline-btn"
                  className="terrain-btn"
                  onClick={() => onOpenSaveOffline(catalogItem)}
                >
                  <Icon name="download" />
                  <span>保存到雪场卡</span>
                </button>
              )}

              <button
                type="button"
                className="terrain-btn"
                onClick={() => onOpenLesson(lesson.id)}
              >
                <Icon name="layers" />
                <span>回看路线图</span>
              </button>
            </div>
          </div>
        </article>
      )}

      <p className="safety-foot">
        滑行前收好手机，滑行中不发提醒。只在上方能看见、又不挡道的地方停稳后再打开复盘。
        <a href={ALPINE_CODE_URL} target="_blank" rel="noopener noreferrer">
          雪道安全守则 ↗
        </a>
      </p>
    </section>
  )
}
