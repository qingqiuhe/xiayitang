import { useMemo, useState } from 'react'
import { DataManagementPanel } from '../components/DataManagementPanel.tsx'
import { Icon } from '../components/Icons.tsx'
import { describeStreakContext, formatLogTime } from '../engine/recommender.ts'
import type { ImportParseResult } from '../engine/storage.ts'
import type {
  LessonCatalog,
  LessonCatalogItem,
  LessonId,
  OfflineLessonStatus,
  PracticeLog,
  SafetyRecoveryRecord,
  SafetyStatus,
} from '../types/domain.ts'

interface LogPageProps {
  catalog: LessonCatalog
  logs: readonly PracticeLog[]
  safety: SafetyStatus
  safetyRecovery: SafetyRecoveryRecord | null
  clearedUnsafeIds: readonly string[]
  declinedTargetLogId: string | null
  offlineMap: Record<LessonId, OfflineLessonStatus>
  isOnline: boolean
  storageWritable: boolean
  storageError: string | null
  onUndoLatest: () => void
  onDeclineProgression: (logId: string, stayLessonId: LessonId) => void
  onOpenLesson: (id: LessonId, openRefIndex?: number) => void
  onOpenSnow: (id: LessonId) => void
  onOpenSafetyResume: (id: LessonId) => void
  onOpenSaveOffline: (item: LessonCatalogItem) => void
  onRemoveOffline: (id: LessonId) => void
  onReconcileOffline: () => void
  onImportLogs: (mode: 'merge' | 'replace', parsed: NonNullable<ImportParseResult['bundle']>) => void
  onOpenClearModal: () => void
}

export function LogPage({
  catalog,
  logs,
  safety,
  safetyRecovery,
  clearedUnsafeIds,
  declinedTargetLogId,
  offlineMap,
  isOnline,
  storageWritable,
  storageError,
  onUndoLatest,
  onDeclineProgression,
  onOpenLesson,
  onOpenSnow,
  onOpenSafetyResume,
  onOpenSaveOffline,
  onRemoveOffline,
  onReconcileOffline,
  onImportLogs,
  onOpenClearModal,
}: LogPageProps) {
  const [lessonFilter, setLessonFilter] = useState<string>('ALL')
  const [dateFilter, setDateFilter] = useState<string>('ALL')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const byId = useMemo(
    () => new Map<LessonId, LessonCatalogItem>(catalog.lessons.map((l) => [l.id, l])),
    [catalog],
  )

  const distinctDates = useMemo(() => {
    const set = new Set<string>()
    for (const l of logs) set.add(l.localDate)
    return [...set].sort((a, b) => (a < b ? 1 : -1))
  }, [logs])

  const filteredLogs = useMemo(
    () =>
      logs.filter((l) => {
        if (lessonFilter !== 'ALL' && l.lessonId !== lessonFilter) return false
        if (dateFilter !== 'ALL' && l.localDate !== dateFilter) return false
        return true
      }),
    [logs, lessonFilter, dateFilter],
  )

  const latest = logs[0] ?? null
  const showFilters = logs.length >= 2 || lessonFilter !== 'ALL' || dateFilter !== 'ALL'

  return (
    <section
      id="page-log"
      className="wrap single"
      data-log-count={String(logs.length)}
      data-paused={String(safety.paused)}
    >
      <h1>下一趟练什么？</h1>

      {!storageWritable && (
        <div className="callout-warn mb-md" role="status" id="log-storage-warning">
          <strong>本地存储不可用：</strong>
          {storageError ?? '浏览器禁止写入本地存储。'} 离开或刷新后记录可能丢失。
        </div>
      )}

      <div aria-live="polite" id="log-latest-recommendation">
        {!latest ? (
          <div className="card card-pad stack-md" id="log-empty-state">
            <h2>还没有记录</h2>
            <p className="text-quiet">
              停稳后记一次观察结果，这里会给出下一趟建议。
            </p>
            <div>
              <button
                type="button"
                id="log-empty-open-card"
                className="action"
                onClick={() => onOpenSnow('D2')}
              >
                <span>打开首张雪场卡</span>
                <Icon name="arrow" />
              </button>
            </div>
          </div>
        ) : safety.paused ? (
          <article className="card result-card">
            <div className="row row-wrap gap-sm">
              <span className="badge badge-danger">
                <Icon name="shield" />
                先暂停
              </span>
              <small>
                {safety.triggerLog?.lessonShortTitle} · {safety.triggerLog?.resultLabel}
              </small>
            </div>
            <h2>先暂停这项练习</h2>
            <p className="result-detail">{safety.reason}</p>
            <dl className="rec-meta">
              <dt>说明</dt>
              <dd>{safety.recoveryHint}</dd>
            </dl>
            <div className="result-actions">
              <button
                type="button"
                id="log-pause-resume-btn"
                className="action danger"
                onClick={() => onOpenSafetyResume(safety.triggerLog?.lessonId ?? latest.lessonId)}
              >
                <span>查看恢复条件</span>
                <Icon name="arrow" />
              </button>
              <button
                type="button"
                className="action secondary"
                onClick={() => onOpenLesson('B4')}
              >
                <span>看钟摆停板预习</span>
                <Icon name="next" />
              </button>
            </div>
          </article>
        ) : latest.resultKind === 'unsafe' ? (() => {
          const resumeId = safetyRecovery?.lessonId ?? latest.lessonId
          const resumeItem = byId.get(resumeId)
          const resumeBlocked = !isOnline && !offlineMap[resumeId]?.verified
          return (
            <article className="card result-card">
              <div className="row row-wrap gap-sm">
                <span className="badge badge-ok">
                  <Icon name="check" />
                  已确认恢复
                </span>
                <small>
                  {safetyRecovery ? formatLogTime(safetyRecovery.at) : '暂停已解除'}
                </small>
              </div>
              <h2 id="log-rec-headline">可从基础提示重新开始</h2>
              <p className="result-detail" id="log-rec-detail">
                上次（{latest.lessonShortTitle}）的“{latest.resultLabel}”记录已保留。请在熟悉、开阔的缓坡谨慎滑行。
              </p>
              <div className="result-actions">
                <button
                  type="button"
                  id="log-go-current-snow"
                  className="action"
                  disabled={resumeBlocked}
                  onClick={() => onOpenSnow(resumeId)}
                >
                  <span>
                    {resumeBlocked
                      ? `《${resumeItem?.shortTitle ?? latest.lessonShortTitle}》（需联网）`
                      : `打开《${resumeItem?.shortTitle ?? latest.lessonShortTitle}》雪场卡`}
                  </span>
                  <Icon name="arrow" />
                </button>
              </div>
            </article>
          )
        })() : (() => {
          const rec = latest.recommendation
          const streakNote = describeStreakContext(latest)
          const targetId = rec.targetLessonId ?? latest.lessonId
          const targetItem = byId.get(targetId)
          const isDifferentTarget = targetId !== latest.lessonId && Boolean(targetItem)
          const declined = declinedTargetLogId === latest.id
          const isOptionalMove =
            rec.targetMode === 'optional_advance' || rec.targetMode === 'optional_switch'
          const targetSaved = Boolean(offlineMap[targetId]?.verified)
          const targetOfflineBlocked = !isOnline && !targetSaved
          const currentSaved = Boolean(offlineMap[latest.lessonId]?.verified)
          const currentOfflineBlocked = !isOnline && !currentSaved

          return (
            <article className="card result-card">
              <div className="row row-wrap gap-sm">
                <small>
                  {latest.lessonShortTitle} · {latest.resultLabel}
                </small>
                {streakNote && (
                  <span
                    className={`badge ${
                      latest.resultKind === 'unclear'
                        ? 'badge-neutral'
                        : latest.terrainChanged
                          ? 'badge-warn'
                          : 'badge-info'
                    }`}
                    id="log-streak-badge"
                  >
                    {streakNote}
                  </span>
                )}
                {rec.coachSuggested && (
                  <span className="badge badge-warn">建议教练观察</span>
                )}
              </div>

              <h2 id="log-rec-headline">{rec.headline}</h2>
              <p className="result-detail" id="log-rec-detail">
                {rec.detail}
              </p>

              <dl className="rec-meta">
                <dt>原因</dt>
                <dd>{rec.reason}</dd>
                <dt>条件</dt>
                <dd>
                  {rec.condition}
                  {declined ? '（已选择先留在当前课）' : ''}
                </dd>
              </dl>

              <div className="result-actions">
                {isDifferentTarget && targetItem && !declined ? (
                  <>
                    <button
                      type="button"
                      id="log-go-target-btn"
                      className="action"
                      disabled={targetOfflineBlocked}
                      onClick={() => onOpenLesson(targetId)}
                    >
                      <span>
                        {targetOfflineBlocked
                          ? `《${targetItem.shortTitle}》（需联网）`
                          : isOptionalMove
                            ? `查看《${targetItem.shortTitle}》`
                            : `回到《${targetItem.shortTitle}》`}
                      </span>
                      <Icon name="arrow" />
                    </button>
                    <button
                      type="button"
                      id="log-stay-current-btn"
                      className="action secondary"
                      disabled={currentOfflineBlocked}
                      onClick={() => onDeclineProgression(latest.id, latest.lessonId)}
                    >
                      <span>
                        {currentOfflineBlocked
                          ? `《${latest.lessonShortTitle}》（需联网）`
                          : `先留在《${latest.lessonShortTitle}》`}
                      </span>
                      <Icon name="next" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    id="log-go-current-snow"
                    className="action"
                    disabled={currentOfflineBlocked}
                    onClick={() => onOpenSnow(latest.lessonId)}
                  >
                    <span>
                      {currentOfflineBlocked
                        ? `《${latest.lessonShortTitle}》（需联网）`
                        : '打开下一趟雪场卡'}
                    </span>
                    <Icon name="arrow" />
                  </button>
                )}

                {typeof rec.refIndex === 'number' && !currentOfflineBlocked && (
                  <button
                    type="button"
                    id="log-open-ref-btn"
                    className="link-btn"
                    onClick={() => onOpenLesson(latest.lessonId, rec.refIndex)}
                  >
                    查看教材依据 ↗
                  </button>
                )}
              </div>
            </article>
          )
        })()}
      </div>

      {logs.length > 0 && (
        <section aria-labelledby="history-heading">
          <div className="space history-head">
            <h2 id="history-heading">练习记录</h2>
            <small id="log-total-count">共 {logs.length} 趟</small>
          </div>

          {showFilters && (
            <div className="filter-row">
              <label>
                <span className="sr-only">按课程筛选</span>
                <select
                  id="log-filter-lesson"
                  className="filter-select"
                  value={lessonFilter}
                  onChange={(e) => setLessonFilter(e.target.value)}
                >
                  <option value="ALL">全部课程</option>
                  {catalog.lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.id} · {l.shortTitle}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span className="sr-only">按日期筛选</span>
                <select
                  id="log-filter-date"
                  className="filter-select"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                >
                  <option value="ALL">全部日期</option>
                  {distinctDates.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <div className="log-list" id="log-entries-list">
            {filteredLogs.length === 0 ? (
              <p className="fine">当前筛选条件下没有记录。</p>
            ) : (
              filteredLogs.map((entry) => {
                const isLatest = latest?.id === entry.id
                const expanded = expandedId === entry.id
                return (
                  <div key={entry.id} className="log-entry">
                    <div className="log-entry-main">
                      <span className="mono-meta">
                        {formatLogTime(entry.timestamp)}
                      </span>
                      <div className="log-entry-info">
                        <div className="log-entry-title">
                          <span>{entry.resultLabel}</span>
                          <span className="badge badge-neutral">{entry.lessonShortTitle}</span>
                          {entry.terrainChanged && (
                            <span className="badge badge-warn">换了场地</span>
                          )}
                          {entry.streak >= 2 && (
                            <span className="badge badge-info">连 ×{entry.streak}</span>
                          )}
                        </div>
                        <div className="log-entry-sub">
                          {entry.recommendation.headline}
                        </div>
                      </div>
                      <div className="log-entry-actions">
                        <button
                          type="button"
                          className="expand-btn"
                          aria-expanded={expanded}
                          onClick={() => setExpandedId(expanded ? null : entry.id)}
                        >
                          {expanded ? '收起' : '详情'}
                        </button>
                        {isLatest && (
                          <button
                            type="button"
                            id="log-undo-latest"
                            className="undo-btn"
                            onClick={onUndoLatest}
                          >
                            撤销
                          </button>
                        )}
                      </div>
                    </div>

                    {expanded && (
                      <div className="log-snapshot">
                        <div>
                          <strong>建议：</strong>
                          {entry.recommendation.detail}
                        </div>
                        <div>
                          <strong>原因：</strong>
                          {entry.recommendation.reason}
                        </div>
                        <div>
                          <strong>条件：</strong>
                          {entry.recommendation.condition}
                        </div>
                        <div className="mono-meta">
                          {entry.id} · {entry.lessonId} v{entry.lessonVersion} · {entry.ruleVersion}
                        </div>
                        <div>
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => onOpenLesson(entry.lessonId)}
                          >
                            回到《{entry.lessonShortTitle}》 →
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </section>
      )}

      <p className="fine" id="log-privacy-note">
        {storageWritable
          ? '记录仅存本机浏览器，不上传；清理存储或换设备可能丢失。'
          : '浏览器未开放本地存储，当前记录仅在本页会话内有效。'}
      </p>

      <DataManagementPanel
        catalog={catalog}
        logs={logs}
        safetyRecovery={safetyRecovery}
        clearedUnsafeIds={clearedUnsafeIds}
        offlineMap={offlineMap}
        isOnline={isOnline}
        onOpenSaveOffline={onOpenSaveOffline}
        onRemoveOffline={onRemoveOffline}
        onReconcileOffline={onReconcileOffline}
        onImportLogs={onImportLogs}
        onOpenClearModal={onOpenClearModal}
      />
    </section>
  )
}
