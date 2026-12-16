import { useState } from 'react'
import { Icon, VideoThumbArt } from '../components/Icons.tsx'
import { SlopeDiagram } from '../components/SlopeDiagram.tsx'
import type { LocalVideoSession } from '../components/VideoModal.tsx'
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
  loading: boolean
  loadError: string | null
  loadSource: 'network' | 'cache' | null
  phaseIndex: number
  onPhaseChange: (index: number) => void
  offlineStatus: OfflineLessonStatus
  isOnline: boolean
  safety: SafetyStatus
  videoSession: LocalVideoSession | null
  onBackHome: () => void
  onOpenLesson: (id: LessonId) => void
  onOpenSnow: (id: LessonId) => void
  onOpenVideo: () => void
  onOpenReference: (refIndex: number) => void
  onOpenSaveOffline: (item: LessonCatalogItem) => void
  onRetryLoad: () => void
}

export function LessonPage({
  lesson,
  catalogItem,
  loading,
  loadError,
  loadSource,
  phaseIndex,
  onPhaseChange,
  offlineStatus,
  isOnline,
  safety,
  videoSession,
  onBackHome,
  onOpenLesson,
  onOpenSnow,
  onOpenVideo,
  onOpenReference,
  onOpenSaveOffline,
  onRetryLoad,
}: LessonPageProps) {
  const [pauseSignal, setPauseSignal] = useState(0)

  const handleOpenVideo = () => {
    setPauseSignal((n) => n + 1)
    onOpenVideo()
  }

  const handleOpenRef = (idx: number) => {
    setPauseSignal((n) => n + 1)
    onOpenReference(idx)
  }

  const withdrawn = Boolean(catalogItem.withdrawn || offlineStatus.withdrawn || lesson?.publish.withdrawn)
  const saved = offlineStatus.verified

  if (loading && !lesson) {
    return (
      <section id="page-learn" className="wrap single">
        <div className="card offline-empty">
          <h1>{catalogItem.shortTitle}</h1>
          <p>正在加载课程包…</p>
        </div>
      </section>
    )
  }

  if (!lesson || loadError) {
    return (
      <section id="page-learn" className="wrap single">
        <div className="trail" style={{ marginBottom: 14 }}>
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
              未离线保存
            </span>
          </div>
          <h1>{catalogItem.shortTitle}</h1>
          <p>{loadError ?? '当前无法加载这节课。请联网后打开并点击“保存到雪场卡”。'}</p>
          <div className="callout-info">
            <strong>课前条件：</strong>
            {catalogItem.prerequisites}
          </div>
          <div className="mgmt-buttons">
            <button type="button" className="action compact" onClick={onRetryLoad}>
              <span>重新尝试加载</span>
              <Icon name="refresh" />
            </button>
            <button type="button" className="action secondary compact" onClick={onBackHome}>
              返回首页查看已保存课程
            </button>
          </div>
        </div>
      </section>
    )
  }

  const safePhase = lesson.diagram.phases[phaseIndex] ?? lesson.diagram.phases[lesson.diagram.defaultPhase]
  const hasVerifiedVideo = lesson.video.status === 'verified_local'

  return (
    <section id="page-learn" className="wrap">
      <div className="lesson-head-row">
        <nav className="trail" aria-label="当前位置">
          <button type="button" className="trail-btn" onClick={onBackHome}>
            <Icon name="slope" />
            <span>{lesson.stageLabel}</span>
          </button>
          <span className="trail-slash">/</span>
          <span className="trail-muted">{lesson.shortTitle}</span>
        </nav>

        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {lesson.practiceMode === 'preview_and_coach' && (
            <span className="badge badge-warn">仅作预习及教练指导复习</span>
          )}
          {saved ? (
            <span className="badge badge-ok" id="lesson-offline-badge">
              <Icon name="check" />
              已离线保存
            </span>
          ) : (
            <span className="badge badge-neutral" id="lesson-offline-badge">
              {isOnline ? '未离线保存' : '需联网'}
            </span>
          )}
          {loadSource === 'cache' && (
            <span className="badge badge-info">正从离线副本读取</span>
          )}
        </div>
      </div>

      <h1 id="lesson-title">{lesson.title}</h1>

      {safety.paused && (
        <div className="callout-danger" style={{ marginBottom: 22 }} id="lesson-pause-notice">
          <strong>当前处于安全暂停状态：</strong>
          {safety.reason} 你仍可以浏览本课讲解、路线图和教材依据，但需先确认恢复条件才能进入上雪练习。
        </div>
      )}

      {withdrawn && (
        <div className="callout-danger" style={{ marginBottom: 22 }}>
          <strong>本课已撤回：</strong>
          {lesson.publish.withdrawnReason ?? catalogItem.withdrawnReason ?? '教研已暂时停用本课的上雪练习入口，你的历史记录仍会保留。'}
        </div>
      )}

      <div className="lesson-layout">
        <SlopeDiagram
          lessonId={lesson.id}
          diagram={lesson.diagram}
          phaseIndex={safePhase.index}
          onPhaseChange={onPhaseChange}
          pauseSignal={pauseSignal}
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
            id="open-video-btn"
            className="clip-row"
            onClick={handleOpenVideo}
          >
            <span className="clip-thumb" aria-hidden="true">
              <VideoThumbArt hasClip={hasVerifiedVideo} />
              <span className="clip-play-dot">
                <Icon name="play" />
              </span>
            </span>
            <span className="clip-meta">
              <small>{lesson.video.lessonLabel}</small>
              <span className="clip-title">{lesson.video.title}</span>
              <span className="clip-time">
                {lesson.video.timeLabel ? (
                  <span className="mono">{lesson.video.timeLabel}</span>
                ) : (
                  <small>查看摘要说明</small>
                )}
                {hasVerifiedVideo && (
                  <span className={`badge ${videoSession ? 'badge-ok' : 'badge-neutral'}`}>
                    {videoSession ? '已载入本机视频' : '需本机视频'}
                  </span>
                )}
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
                    ? '查看暂停与恢复条件'
                    : lesson.practiceMode === 'preview_and_coach'
                      ? '打开预习雪场卡'
                      : '打开雪场练习卡'}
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
                  ? `更新离线副本（v${offlineStatus.latestVersion}）`
                  : saved
                    ? `已离线保存（约 ${formatBytes(offlineStatus.bytes ?? catalogItem.bytes)}）`
                    : !isOnline
                      ? '联网后可保存到雪场卡'
                      : '保存到雪场卡（离线可用）'}
              </span>
            </button>

            <span className="hint">{lesson.prereqShortHint}</span>
          </div>
        </div>
      </div>

      <section className="refs-section" aria-labelledby="refs-heading">
        <div className="space refs-head" style={{ flexWrap: 'wrap' }}>
          <h2 id="refs-heading">这趟为什么这样练</h2>
          <small>CASI 教材对照</small>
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
        <p className="fine">
          练习卡和路线图为自学整理。视频讲解、教材要点和个人复盘分别标注；没有视频也能读图并完成练习。
        </p>
      </section>

      <details className="meta-details" id="lesson-prereqs-details">
        <summary>
          <span>课前条件与退回路径</span>
          <Icon name="next" />
        </summary>
        <div className="stack-sm" style={{ padding: '6px 0 14px', borderTop: '1px solid var(--surface-tint)' }}>
          <p style={{ fontSize: 14, lineHeight: 1.65 }}>{lesson.prerequisites}</p>
          <ul className="bullet-list">
            {lesson.prerequisiteItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p style={{ fontSize: 13, color: 'var(--quiet)' }}>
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
                先回看前置课程（{lesson.fallbackLessonId}） →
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
