import { useMemo, useState } from 'react'
import { Icon } from '../components/Icons.tsx'
import {
  COMMON_PROBLEM_CHIPS,
  STAGE_GROUPS,
  UNKNOWN_SEARCH_STAGES,
} from '../data/directory.ts'
import { formatLogTime, getContinuePracticeInfo } from '../engine/recommender.ts'
import { searchProblems } from '../engine/search.ts'
import type {
  LessonCatalog,
  LessonCatalogItem,
  LessonId,
  OfflineLessonStatus,
  OnboardingState,
  PracticeLog,
  SafetyRecoveryRecord,
  SafetyStatus,
  StageCode,
} from '../types/domain.ts'

interface HomePageProps {
  catalog: LessonCatalog
  logs: readonly PracticeLog[]
  safety: SafetyStatus
  safetyRecovery: SafetyRecoveryRecord | null
  onboarding: OnboardingState
  declinedTargetLogId: string | null
  offlineMap: Record<LessonId, OfflineLessonStatus>
  isOnline: boolean
  onOpenLesson: (id: LessonId) => void
  onOpenSnow: (id: LessonId) => void
  onOpenSafetyResume: (id: LessonId) => void
  onOpenOnboarding: () => void
  onOpenLog: () => void
}

export function HomePage({
  catalog,
  logs,
  safety,
  safetyRecovery,
  onboarding,
  declinedTargetLogId,
  offlineMap,
  isOnline,
  onOpenLesson,
  onOpenSnow,
  onOpenSafetyResume,
  onOpenOnboarding,
  onOpenLog,
}: HomePageProps) {
  const [query, setQuery] = useState('')
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null)
  const [stageFilter, setStageFilter] = useState<'ALL' | StageCode>('ALL')

  const byId = useMemo(
    () => new Map<LessonId, LessonCatalogItem>(catalog.lessons.map((l) => [l.id, l])),
    [catalog],
  )

  const continueInfo = useMemo(
    () => getContinuePracticeInfo(logs, safety, declinedTargetLogId, safetyRecovery),
    [logs, safety, declinedTargetLogId, safetyRecovery],
  )

  const searchResult = useMemo(
    () => searchProblems(query, catalog.lessons),
    [query, catalog.lessons],
  )

  const hasQuery = searchResult.query.length > 0
  const queryState = !hasQuery ? 'idle' : searchResult.matches.length > 0 ? 'matched' : 'unknown'
  const selectedStage = UNKNOWN_SEARCH_STAGES.find((s) => s.id === selectedStageId) ?? null
  const visibleStageGroups =
    stageFilter === 'ALL' ? STAGE_GROUPS : STAGE_GROUPS.filter((g) => g.code === stageFilter)

  const onboardingHint = useMemo(() => {
    if (!onboarding.completed || onboarding.canStop === 'skipped') return null
    if (onboarding.canStop === 'no' || onboarding.canStop === 'unsure') {
      return {
        text: '暂不确定能否随时停住，建议先从上雪准备与规则开始，并在教练协助下练习。',
        lessonId: 'A1' as LessonId,
        cta: '从上雪准备开始',
      }
    }
    if (onboarding.canStop === 'yes' && onboarding.canLinkTurns === 'no') {
      return {
        text: '已能安全停住，可从单个弯与换刃衔接开始。',
        lessonId: 'C3' as LessonId,
        cta: '看单个前刃弯',
      }
    }
    if (onboarding.canStop === 'yes' && onboarding.canLinkTurns === 'yes') {
      return {
        text: '已能连续转弯，常觉得越滑越快可从弯形与控速开始。',
        lessonId: 'D2' as LessonId,
        cta: '看弯形与控速',
      }
    }
    return null
  }, [onboarding])

  const renderLessonCard = (item: LessonCatalogItem) => {
    const off = offlineMap[item.id]
    const saved = Boolean(off?.verified)
    const withdrawn = Boolean(item.withdrawn || off?.withdrawn)
    const blockedOffline = !isOnline && !saved

    return (
      <button
        key={item.id}
        type="button"
        id={`lesson-card-${item.id}`}
        className={`lesson-item${blockedOffline ? ' is-offline-dim' : ''}`}
        data-lesson-id={item.id}
        data-offline-saved={String(saved)}
        onClick={() => onOpenLesson(item.id)}
      >
        <div className="lesson-item-head">
          <div className="lesson-item-badges">
            <span className="mono-meta">{item.id}</span>
            {item.practiceMode === 'preview_and_coach' && (
              <span className="badge badge-warn">预习 · 教练指导</span>
            )}
            {withdrawn ? (
              <span className="badge badge-danger">已撤回</span>
            ) : saved ? (
              <span className="badge badge-ok">
                <Icon name="check" />
                已离线
              </span>
            ) : !isOnline ? (
              <span className="badge badge-neutral">需联网</span>
            ) : null}
            {off?.updateAvailable && !withdrawn && (
              <span className="badge badge-info">有更新</span>
            )}
          </div>
          <Icon name="next" className="ico lesson-item-chevron" />
        </div>
        <h4>{item.shortTitle}</h4>
        <p className="lesson-item-q">{item.title}</p>
      </button>
    )
  }

  return (
    <section
      id="page-home"
      className="wrap"
      data-has-logs={String(logs.length > 0)}
      data-paused={String(safety.paused)}
      data-query-state={queryState}
    >
      <div className="home-hero">
        <h1>今天滑哪一趟？</h1>
      </div>

      <div className="home-stack">
        {safety.paused && (
          <section
            id="home-pause-banner"
            className="pause-banner"
            aria-labelledby="home-pause-title"
          >
            <div className="pause-banner-head">
              <Icon name="shield" />
              <h2 id="home-pause-title">先暂停上雪练习</h2>
            </div>
            <p>
              <strong>原因：</strong>
              {safety.reason}
            </p>
            <p>找现场教练确认两侧能安全停住，确认条件后恢复。</p>
            <div className="pause-actions">
              <button
                type="button"
                id="home-pause-resume-btn"
                className="action danger compact"
                onClick={() => onOpenSafetyResume(safety.triggerLog?.lessonId ?? 'D2')}
              >
                查看恢复条件
              </button>
              <button
                type="button"
                id="home-pause-b4-btn"
                className="action outline compact"
                onClick={() => onOpenLesson('B4')}
              >
                看钟摆停板预习
              </button>
              <button
                type="button"
                className="action outline compact"
                onClick={onOpenLog}
              >
                复盘记录
              </button>
            </div>
          </section>
        )}

        {continueInfo && (() => {
          const { log, recommendedLessonId, isOptionalMove, badgeLabel, headline, detail } =
            continueInfo
          const targetItem = byId.get(recommendedLessonId)
          if (!targetItem) return null
          const targetSaved = Boolean(offlineMap[recommendedLessonId]?.verified)
          const targetOfflineBlocked = !isOnline && !targetSaved
          return (
            <section
              id="home-continue-card"
              className="card continue-card"
              aria-labelledby="home-continue-title"
            >
              <div>
                <div className="continue-meta">
                  {badgeLabel} · {log.lessonShortTitle} · {formatLogTime(log.timestamp)}
                </div>
                <h2 id="home-continue-title">{headline}</h2>
                <p>{detail}</p>
                {targetOfflineBlocked && (
                  <small className="block mt-xs text-danger">
                    《{targetItem.shortTitle}》需联网查看。
                  </small>
                )}
              </div>
              <div className="stack-sm">
                <button
                  type="button"
                  id="home-continue-snow-btn"
                  className="action compact"
                  disabled={targetOfflineBlocked}
                  onClick={() => onOpenSnow(recommendedLessonId)}
                >
                  <span>
                    {targetOfflineBlocked
                      ? '需联网查看'
                      : isOptionalMove
                        ? `打开《${targetItem.shortTitle}》`
                        : '打开雪场卡'}
                  </span>
                  <Icon name="arrow" />
                </button>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => onOpenLesson(recommendedLessonId)}
                >
                  看动作拆解
                </button>
              </div>
            </section>
          )
        })()}

        <section
          id="home-problems-section"
          className="card section-card"
          aria-labelledby="home-problems-title"
        >
          <div className="section-head">
            <h2 id="home-problems-title">我遇到的问题</h2>
          </div>

          <form
            className="search-form"
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
            }}
          >
            <div className="search-input-wrap">
              <Icon name="search" />
              <label htmlFor="problem-search-input" className="sr-only">
                搜索遇到的滑雪问题
              </label>
              <input
                id="problem-search-input"
                type="search"
                className="search-input"
                placeholder="输入感受，如“后刃快”“换刃接不上”“反脚”"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setSelectedStageId(null)
                }}
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  id="problem-search-clear"
                  className="search-clear"
                  aria-label="清空搜索词"
                  onClick={() => {
                    setQuery('')
                    setSelectedStageId(null)
                  }}
                >
                  <Icon name="close" />
                </button>
              )}
            </div>
          </form>

          <div className="chip-list" aria-label="常见问题快捷选项">
            {COMMON_PROBLEM_CHIPS.map((chip) => {
              const selected = query.trim() === chip.query
              return (
                <button
                  key={chip.id}
                  type="button"
                  id={chip.id}
                  className={`chip${selected ? ' is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => {
                    setQuery(selected ? '' : chip.query)
                    setSelectedStageId(null)
                  }}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>

          {hasQuery && (
            <div className="search-results" id="problem-search-results" aria-live="polite">
              {searchResult.matches.length > 0 ? (
                <>
                  <p className="search-results-head">
                    候选观察课（
                    {searchResult.matchedGroupLabel
                      ? `${searchResult.matchedGroupLabel} · `
                      : ''}
                    仅作观察切入点）
                  </p>
                  <div className="lesson-grid">
                    {searchResult.matches.map((m) => {
                      const item = byId.get(m.lessonId)
                      return item ? renderLessonCard(item) : null
                    })}
                  </div>
                </>
              ) : (
                <div id="problem-search-unknown">
                  <div className="callout-info">
                    未收录“<strong>{searchResult.query}</strong>”，不做动作猜测。选你当前的滑行阶段：
                  </div>

                  <div className="stage-fallback-list">
                    {UNKNOWN_SEARCH_STAGES.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        id={`unknown-${opt.id}`}
                        className={`stage-opt${selectedStageId === opt.id ? ' is-selected' : ''}`}
                        aria-pressed={selectedStageId === opt.id}
                        onClick={() => setSelectedStageId(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {selectedStage && (
                    <div className="mt-md">
                      {selectedStage.note && (
                        <div className="callout-warn mb-md">
                          {selectedStage.note}
                        </div>
                      )}
                      <div className="lesson-grid">
                        {selectedStage.lessonIds.map((id) => {
                          const item = byId.get(id)
                          return item ? renderLessonCard(item) : null
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        <section
          id="home-directory-section"
          className="card section-card"
          aria-labelledby="home-directory-title"
          data-stage-filter={stageFilter}
        >
          <div className="space row-wrap section-head">
            <h2 id="home-directory-title">按顺序学</h2>
            <button
              type="button"
              id="home-reopen-onboarding"
              className="link-btn"
              onClick={onOpenOnboarding}
            >
              {onboarding.completed ? '重选起步状态' : '起步自测'}
            </button>
          </div>

          {onboardingHint && !safety.paused && (
            <div className="home-guidance-row">
              <span>{onboardingHint.text}</span>
              <button
                type="button"
                className="link-btn"
                onClick={() => onOpenLesson(onboardingHint.lessonId)}
              >
                {onboardingHint.cta} →
              </button>
            </div>
          )}

          <div className="stage-filter-bar" role="group" aria-label="按阶段筛选课程">
            <button
              type="button"
              id="stage-filter-ALL"
              className={`chip${stageFilter === 'ALL' ? ' is-selected' : ''}`}
              aria-pressed={stageFilter === 'ALL'}
              onClick={() => setStageFilter('ALL')}
            >
              全部 {catalog.lessons.length}
            </button>
            {STAGE_GROUPS.map((g) => (
              <button
                key={g.code}
                type="button"
                id={`stage-filter-${g.code}`}
                className={`chip${stageFilter === g.code ? ' is-selected' : ''}`}
                aria-pressed={stageFilter === g.code}
                onClick={() => setStageFilter(g.code)}
              >
                {g.code} {g.shortLabel}
              </button>
            ))}
          </div>

          {visibleStageGroups.map((group) => (
            <div key={group.code} className="stage-block">
              <div className="stage-header">
                <div className="stage-title-row">
                  <span className="stage-code" aria-hidden="true">
                    {group.code}
                  </span>
                  <h3>{group.title}</h3>
                </div>
              </div>
              <p className="stage-checkpoint">{group.checkpoint}</p>
              {group.note && <p className="stage-prereq-note">{group.note}</p>}
              <div className="lesson-grid">
                {group.lessonIds.map((id) => {
                  const item = byId.get(id)
                  return item ? renderLessonCard(item) : null
                })}
              </div>
            </div>
          ))}
        </section>

        <footer className="home-footer">
          <p>
            仅适用成人压雪道自学练习（不含儿童、野雪、公园或竞速）；共 5 阶段 24 课，E6 反脚单列前置条件。
          </p>
          <p>
            仅作练习观察记录，不判断雪道安全，不替代现场教练、不用于水平认证，非 CASI 官方考级标准。
          </p>
        </footer>
      </div>
    </section>
  )
}
