import { useRef } from 'react'
import { ExplainerThumbArt, Icon } from '../components/Icons.tsx'
import { SlopeDiagram, type SlopeDiagramHandle } from '../components/SlopeDiagram.tsx'
import { TEXTBOOKS } from '../data/textbooks.ts'
import { formatBytes } from '../engine/offline.ts'
import type {
  LessonCatalogItem,
  LessonId,
  LessonPack,
  OfflineLessonStatus,
  SafetyStatus,
} from '../types/domain.ts'

interface LessonPageProps {
  lesson: LessonPack | null
  catalogItem: LessonCatalogItem
  fallbackShortTitle?: string
  loading: boolean
  loadError: string | null
  loadSource: 'network' | 'cache' | null
  phaseIndex: number
  onPhaseChange: (index: number) => void
  offlineStatus: OfflineLessonStatus
  isOnline: boolean
  safety: SafetyStatus
  onBackHome: () => void
  onOpenLesson: (id: LessonId) => void
  onOpenSnow: (id: LessonId) => void
  onOpenExplainer: () => void
  onOpenReference: (refIndex: number) => void
  onOpenSaveOffline: (item: LessonCatalogItem) => void
  onRetryLoad: () => void
}

export function LessonPage({
  lesson,
  catalogItem,
  fallbackShortTitle,
  loading,
  loadError,
  loadSource,
  phaseIndex,
  onPhaseChange,
  offlineStatus,
  isOnline,
  safety,
  onBackHome,
  onOpenLesson,
  onOpenSnow,
  onOpenExplainer,
  onOpenReference,
  onOpenSaveOffline,
  onRetryLoad,
}: LessonPageProps) {
  const diagramRef = useRef<SlopeDiagramHandle | null>(null)

  const handleOpenExplainer = () => {
    diagramRef.current?.pause()
    onOpenExplainer()
  }

  const handleOpenRef = (idx: number) => {
    diagramRef.current?.pause()
    onOpenReference(idx)
  }

  const withdrawn = Boolean(catalogItem.withdrawn || offlineStatus.withdrawn || lesson?.publish.withdrawn)
  const saved = offlineStatus.verified

  if (loading && !lesson) {
    return (
      <section id="page-learn" className="wrap single" data-lesson={catalogItem.id}>
        <div className="card offline-empty">
          <h1>{catalogItem.shortTitle}</h1>
          <p>正在加载课程包…</p>
        </div>
      </section>
    )
  }

  if (!lesson || loadError) {
    return (
      <section id="page-learn" className="wrap single" data-lesson={catalogItem.id}>
        <div className="trail mb-md">
          <button type="button" className="trail-btn" onClick={onBackHome}>
            <Icon name="slope" />
            <span>首页</span>
          </button>
          <span className="trail-slash">/</span>
          <span className="trail-muted">{catalogItem.shortTitle}</span>
        </div>
        <div className="card offline-empty" id="lesson-offline-unavailable">
          <div className="row">
            <span className="badge badge-warn">
              <Icon name="offline" />
              未离线
            </span>
          </div>
          <h1>{catalogItem.shortTitle}</h1>
          <p>{loadError ?? '联网打开并保存后即可离线阅读。'}</p>
          <div className="callout-info">
            <strong>课前条件：</strong>
            {catalogItem.prerequisites}
          </div>
          <div className="mgmt-buttons">
            <button type="button" className="action compact" onClick={onRetryLoad}>
              <span>重新加载</span>
              <Icon name="refresh" />
            </button>
            <button type="button" className="action secondary compact" onClick={onBackHome}>
              返回首页
            </button>
          </div>
        </div>
      </section>
    )
  }

  const safePhase = lesson.diagram.phases[phaseIndex] ?? lesson.diagram.phases[lesson.diagram.defaultPhase]
  const isCoachOnly = lesson.practiceMode === 'preview_and_coach'

  return (
    <section
      id="page-learn"
      className="wrap"
      data-lesson={lesson.id}
      data-source={loadSource ?? 'unknown'}
      data-offline-saved={String(saved)}
      data-coach-only={String(isCoachOnly)}
      data-paused={String(safety.paused)}
    >
      <div className="lesson-head-row">
        <nav className="trail" aria-label="当前位置">
          <button type="button" className="trail-btn" onClick={onBackHome}>
            <Icon name="slope" />
            <span>{lesson.stageLabel}</span>
          </button>
          <span className="trail-slash">/</span>
          <span className="trail-muted">{lesson.shortTitle}</span>
        </nav>

        <div className="row row-wrap gap-xs">
          {isCoachOnly && (
            <span className="badge badge-warn">预习 · 教练指导</span>
          )}
          {saved ? (
            <span className="badge badge-ok" id="lesson-offline-badge">
              <Icon name="check" />
              已离线
            </span>
          ) : !isOnline ? (
            <span className="badge badge-neutral" id="lesson-offline-badge">
              需联网
            </span>
          ) : null}
        </div>
      </div>

      <h1 id="lesson-title">{lesson.title}</h1>

      {safety.paused && (
        <div className="callout-danger mb-md" id="lesson-pause-notice">
          <strong>当前处于安全暂停状态：</strong>
          {safety.reason} 可浏览讲解与教材，确认恢复条件后方可上雪练习。
        </div>
      )}

      {withdrawn && (
        <div className="callout-danger mb-md">
          <strong>本课已撤回：</strong>
          {lesson.publish.withdrawnReason ?? catalogItem.withdrawnReason ?? '教研已停用本课的上雪练习入口，历史记录仍会保留。'}
        </div>
      )}

      <div className="lesson-layout">
        <SlopeDiagram
          key={lesson.id}
          ref={diagramRef}
          lessonId={lesson.id}
          diagram={lesson.diagram}
          phaseIndex={safePhase.index}
          onPhaseChange={onPhaseChange}
        />

        <div className="explain">
          <div aria-live="polite" id="lesson-phase-explain">
            <div className="step-label">
              <span className="mono">0{safePhase.index + 1}</span>
              <span>/</span>
              <span>{safePhase.label}</span>
            </div>
            <h2 id="lesson-phase-heading">{safePhase.heading}</h2>
            <p className="explain-cue" id="lesson-phase-cue">
              {safePhase.cue}
            </p>
          </div>

          <button
            type="button"
            id="open-explainer-btn"
            className="clip-row"
            onClick={handleOpenExplainer}
          >
            <span className="clip-thumb" aria-hidden="true">
              <ExplainerThumbArt />
              <span className="clip-play-dot">
                <Icon name="play" />
              </span>
            </span>
            <span className="clip-meta">
              <span className="clip-title">{lesson.explainer.title}</span>
              <span className="clip-time">
                <span className="mono">{lesson.explainer.durationLabel}</span>
                <span>· 动画与语音拆解</span>
              </span>
            </span>
            <Icon name="next" className="ico clip-chevron" />
          </button>

          <div className="cta-group">
            <button
              type="button"
              id="open-snow-card-btn"
              className="action"
              onClick={() => onOpenSnow(lesson.id)}
            >
              <span>
                {withdrawn
                  ? '查看撤回说明'
                  : safety.paused
                    ? '查看恢复条件'
                    : isCoachOnly
                      ? '打开预习卡'
                      : '打开雪场卡'}
              </span>
              <Icon name="arrow" />
            </button>

            <button
              type="button"
              id="save-offline-trigger-btn"
              className={`save-offline-btn${saved && !offlineStatus.updateAvailable ? ' is-saved' : ''}`}
              disabled={withdrawn || (!isOnline && !saved)}
              onClick={() => onOpenSaveOffline(catalogItem)}
            >
              <Icon name={saved && !offlineStatus.updateAvailable ? 'check' : 'download'} />
              <span>
                {offlineStatus.updateAvailable
                  ? `更新离线副本 · v${offlineStatus.latestVersion}`
                  : saved
                    ? `已离线 · ${formatBytes(offlineStatus.bytes ?? catalogItem.bytes)}`
                    : !isOnline
                      ? '联网后保存'
                      : '保存到雪场卡'}
              </span>
            </button>
          </div>
        </div>
      </div>

      <section className="refs-section" aria-labelledby="refs-heading">
        <div className="refs-head">
          <h2 id="refs-heading">这趟为什么这样练</h2>
        </div>
        <div className="refs-grid">
          {lesson.references.map((ref, idx) => {
            const book = TEXTBOOKS[ref.book]
            return (
              <button
                key={`${ref.book}-${ref.pageLabel}-${idx}`}
                type="button"
                id={`lesson-ref-${idx}`}
                className="ref-card"
                onClick={() => handleOpenRef(idx)}
              >
                <span aria-hidden="true" className={`book-cover book-${book.code}`}>
                  CASI<em>{book.code}</em>
                </span>
                <span className="ref-card-text">
                  <b>{ref.title}</b>
                  <small>
                    {book.shortTitle} · 第 {ref.pageLabel} 页
                  </small>
                </span>
                <Icon name="next" />
              </button>
            )
          })}
        </div>
      </section>

      <details className="meta-details" id="lesson-prereqs-details">
        <summary>
          <span>课前条件与退回路径</span>
          <Icon name="next" />
        </summary>
        <div className="meta-details-body">
          <p className="text-sm">{lesson.prerequisites}</p>
          <ul className="bullet-list">
            {lesson.prerequisiteItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="text-muted">
            <strong>若暂未满足：</strong>
            {lesson.fallbackHint}
          </p>
          {lesson.fallbackLessonId && (
            <div>
              <button
                type="button"
                className="link-btn"
                onClick={() => onOpenLesson(lesson.fallbackLessonId!)}
              >
                先回看《{fallbackShortTitle ?? lesson.fallbackLessonId}》 →
              </button>
            </div>
          )}
        </div>
      </details>

      <details className="meta-details" id="lesson-publish-details">
        <summary>
          <span>课程版本与素材范围（{lesson.id} · v{lesson.version}）</span>
          <Icon name="next" />
        </summary>
        <dl className="meta-details-grid">
          <div>
            <dt>课程编号 / 版本</dt>
            <dd className="mono">
              {lesson.id} / v{lesson.version}
            </dd>
          </div>
          <div>
            <dt>复盘规则版本</dt>
            <dd className="mono">{lesson.ruleVersion}</dd>
          </div>
          <div>
            <dt>编写 / 复核</dt>
            <dd>
              {lesson.publish.author} / {lesson.publish.reviewer}
            </dd>
          </div>
          <div>
            <dt>复核状态 / 日期</dt>
            <dd>
              {lesson.publish.reviewStatus}（{lesson.publish.reviewedAt}）
            </dd>
          </div>
          <div>
            <dt>授权与公开范围</dt>
            <dd>{lesson.publish.licenseStatus}</dd>
          </div>
          <div>
            <dt>可离线范围</dt>
            <dd>{lesson.publish.offlineScope}</dd>
          </div>
        </dl>
      </details>
    </section>
  )
}
