import { useMemo, useState } from 'react'
import { Icon } from '../components/Icons.tsx'
import {
  COMMON_PROBLEM_CHIPS,
  FUTURE_SCOPE_NOTE,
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
  const selectedStage = UNKNOWN_SEARCH_STAGES.find((s) => s.id === selectedStageId) ?? null

  const onboardingHint = useMemo(() => {
    if (!onboarding.completed || onboarding.canStop === 'skipped') return null
    if (onboarding.canStop === 'no' || onboarding.canStop === 'unsure') {
      return {
        text: '你刚才选择“还不能”或“不确定”能否安全停住。建议先阅读“钟摆与定点停板”预习，并在平缓初学区寻求现场教练协助。',
        lessonId: 'B4' as LessonId,
        cta: '先看预习',
      }
    }
    if (onboarding.canStop === 'yes' && onboarding.canLinkTurns === 'no') {
      return {
        text: '你已能安全停住，还在练习把弯接起来。建议先看“连接两个弯”或回顾单个弯的衔接条件。',
        lessonId: 'C5' as LessonId,
        cta: '查看衔接',
      }
    }
    if (onboarding.canStop === 'yes' && onboarding.canLinkTurns === 'yes') {
      return {
        text: '你已能停住并连续转弯。如果常觉得越滑越快，可以从“弯形与控速”开始；打开雪场卡前请再次确认当天地形适合。',
        lessonId: 'D2' as LessonId,
        cta: '进入弯形与控速',
      }
    }
    return null
  }, [onboarding])

  const renderLessonCard = (item: LessonCatalogItem, extraHint?: string) => {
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
        onClick={() => onOpenLesson(item.id)}
      >
        <div>
          <div className="lesson-item-top">
            <div className="lesson-item-badges">
              {item.practiceMode === 'preview_and_coach' && (
                <span className="badge badge-warn">预习 · 教练指导</span>
              )}
              {withdrawn ? (
                <span className="badge badge-danger">已撤回</span>
              ) : saved ? (
                <span className="badge badge-ok">
                  <Icon name="check" />
                  已离线保存
                </span>
              ) : !isOnline ? (
                <span className="badge badge-neutral">需联网</span>
              ) : null}
              {off?.updateAvailable && !withdrawn && (
                <span className="badge badge-info">有更新</span>
              )}
            </div>
            <span className="mono" style={{ color: 'var(--quiet)' }} aria-hidden="true">
              {item.id}
            </span>
          </div>
          <h4>{item.shortTitle}</h4>
          <p className="lesson-item-q">{item.title}</p>
          {extraHint && (
            <small style={{ display: 'block', marginTop: 6, color: 'var(--blue-dark)' }}>
              {extraHint}
            </small>
          )}
        </div>
        <div className="lesson-item-foot">
          <span>
            {withdrawn
              ? '停用练习 · 仍可查记录'
              : blockedOffline
                ? '尚未离线保存 · 需联网查看'
                : '查看动作拆解'}
          </span>
          <Icon name="next" />
        </div>
      </button>
    )
  }

  return (
    <section id="page-home" className="wrap">
      <div className="home-hero">
        <div className="trail">
          <Icon name="slope" />
          <span>单板自学练习册</span>
          <span className="trail-slash">/</span>
          <span className="trail-muted">六课试用版</span>
        </div>
        <h1>每次上雪，只带走一个练习重点</h1>
        <p className="home-lead">
          滑完说清发生了什么，下一趟就知道该观察哪里。知道卡在哪里，直接找问题；不确定下一步，按顺序从能稳定做到的动作开始。
        </p>
      </div>

      <div className="home-stack">
        {/* 1. 先暂停（最高优先级，最近一次为无法稳定停住时显示） */}
        {safety.paused && (
          <section
            id="home-pause-banner"
            className="pause-banner"
            aria-labelledby="home-pause-title"
          >
            <div className="row">
              <span className="badge badge-danger">
                <Icon name="shield" />
                安全优先
              </span>
              <h2 id="home-pause-title">先暂停上雪练习</h2>
            </div>
            <p>
              <strong>原因：</strong>
              {safety.reason}
            </p>
            <p>{safety.recoveryHint}</p>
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
                看“钟摆与定点停板”预习
              </button>
              <button
                type="button"
                className="action outline compact"
                onClick={onOpenLog}
              >
                查看复盘记录
              </button>
            </div>
          </section>
        )}

        {/* 2. 继续上次练习（无记录或暂停时隐藏） */}
        {continueInfo && (() => {
          const { log, recommendedLessonId, isOptionalMove, recovered, badgeLabel, headline, detail } =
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
                  <span className={`badge ${recovered ? 'badge-ok' : 'badge-info'}`}>
                    {badgeLabel}
                  </span>
                  <small className="mono">{formatLogTime(log.timestamp)}</small>
                  <small>
                    上次（{log.lessonShortTitle}）：{log.resultLabel}
                  </small>
                </div>
                <h2 id="home-continue-title">{headline}</h2>
                <p>{detail}</p>
                {targetOfflineBlocked && (
                  <small style={{ display: 'block', marginTop: 6, color: 'var(--warn-ink)' }}>
                    推荐的《{targetItem.shortTitle}》尚未离线保存，当前需联网查看。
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
                  先看动作拆解
                </button>
              </div>
            </section>
          )
        })()}

        {/* 3. 我遇到的问题（始终显示） */}
        <section
          id="home-problems-section"
          className="card section-card"
          aria-labelledby="home-problems-title"
        >
          <div className="section-head">
            <h2 id="home-problems-title">我遇到的问题</h2>
            <p>输入你滑行时的感受（如“后刃快”“脚跟侧快”），或直接点选常见情况。</p>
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
                placeholder="例如：后刃快、脚跟侧快、换刃接不上、节奏不对…"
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
            <button type="submit" id="problem-search-submit" className="action compact">
              查找
            </button>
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
                    与“<strong>{searchResult.query}</strong>”相关的候选课
                    {searchResult.matchedGroupLabel ? `（归类：${searchResult.matchedGroupLabel}）` : ''}
                    ——仅提供观察切入点，不做动作原因诊断：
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
                    <strong>
                      暂未找到与“{searchResult.query}”对应的审核匹配。
                    </strong>
                    <p style={{ marginTop: 4 }}>
                      为了避免猜错动作原因，我们不对未收录的描述做诊断。你可以先选“你在哪个阶段遇到问题”，或直接浏览下方 6 节课程目录，也可以在雪场请教练现场观察。
                    </p>
                  </div>

                  <p style={{ fontSize: 15, fontWeight: 650, marginTop: 16 }}>
                    你在哪个阶段遇到这个问题？
                  </p>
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
                        <strong>{opt.label}</strong>
                        <span>{opt.description}</span>
                      </button>
                    ))}
                  </div>

                  {selectedStage && (
                    <div style={{ marginTop: 16 }}>
                      {selectedStage.note && (
                        <div className="callout-warn" style={{ marginBottom: 12 }}>
                          {selectedStage.note}
                        </div>
                      )}
                      <p className="search-results-head">
                        可先查看这一阶段的相关课程：
                      </p>
                      <div className="lesson-grid">
                        {selectedStage.lessonIds.map((id) => {
                          const item = byId.get(id)
                          return item ? renderLessonCard(item) : null
                        })}
                      </div>
                    </div>
                  )}

                  <p className="fine">
                    或直接往下翻看“按顺序学”里的全部 6 节课程目录。
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 4. 按顺序学（始终显示，仅开放 6 节，无空入口） */}
        <section
          id="home-directory-section"
          className="card section-card"
          aria-labelledby="home-directory-title"
        >
          <div className="space section-head" style={{ flexWrap: 'wrap' }}>
            <div>
              <h2 id="home-directory-title">按顺序学</h2>
              <p>可以直接浏览任意课程的讲解。以下阶段与检查点为产品编排，不能用作 CASI 考级标准。</p>
            </div>
            <button
              type="button"
              id="home-reopen-onboarding"
              className="link-btn"
              onClick={onOpenOnboarding}
            >
              {onboarding.completed ? '重新确认起步条件' : '做两个小问题帮我定位'}
            </button>
          </div>

          {onboardingHint && !safety.paused && (
            <div className="home-guidance-row" style={{ marginBottom: 20 }}>
              <span>{onboardingHint.text}</span>
              <button
                type="button"
                className="link-btn"
                style={{ minHeight: 36 }}
                onClick={() => onOpenLesson(onboardingHint.lessonId)}
              >
                {onboardingHint.cta} →
              </button>
            </div>
          )}

          {STAGE_GROUPS.map((group) => (
            <div key={group.code} className="stage-block">
              <div className="stage-header">
                <div className="stage-title-row">
                  <span className="stage-code" aria-hidden="true">
                    {group.code}
                  </span>
                  <h3>{group.title}</h3>
                </div>
              </div>
              <p className="stage-checkpoint">
                <strong>进入下一阶段前的观察点：</strong>
                {group.checkpoint}
              </p>
              <p className="stage-prereq-note">{group.missingPrereqNote}</p>
              <div className="lesson-grid">
                {group.lessonIds.map((id) => {
                  const item = byId.get(id)
                  return item ? renderLessonCard(item) : null
                })}
              </div>
            </div>
          ))}

          <p className="fine">{FUTURE_SCOPE_NOTE}</p>
        </section>

        <footer className="home-footer">
          <p>
            <strong>使用边界：</strong>
            首版面向成人在开放、压过雪的常规雪道上学习。未成年人教学、野雪、跳台、竞速和极限倒伏不纳入首版。应用不认证滑行水平，不判断某条雪道此时是否安全。
          </p>
          <p>
            看完视频、打开练习卡或完成一次打卡，都不会自动标成“已掌握”。有进步的证据来自你反复观察到的滑行结果。
          </p>
        </footer>
      </div>
    </section>
  )
}
