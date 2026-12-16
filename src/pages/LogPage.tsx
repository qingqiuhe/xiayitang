import { useMemo, useRef, useState } from 'react'
import { Icon } from '../components/Icons.tsx'
import { formatBytes } from '../engine/offline.ts'
import { describeStreakContext, formatLogTime } from '../engine/recommender.ts'
import {
  buildExportBundle,
  parseImportBundle,
  type ImportParseResult,
} from '../engine/storage.ts'
import {
  PUBLISHED_LESSON_IDS,
  type LessonCatalog,
  type LessonCatalogItem,
  type LessonId,
  type OfflineLessonStatus,
  type PracticeLog,
  type SafetyRecoveryRecord,
  type SafetyStatus,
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
  const [importPreview, setImportPreview] = useState<ImportParseResult | null>(null)
  const importInputRef = useRef<HTMLInputElement | null>(null)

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
  const savedCount = PUBLISHED_LESSON_IDS.filter((id) => offlineMap[id]?.verified).length

  const handleExport = () => {
    const bundle = buildExportBundle(logs, safetyRecovery, clearedUnsafeIds)
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `xiayitang-logs-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handlePickImport = async (file: File) => {
    try {
      const text = await file.text()
      const res = parseImportBundle(text, logs)
      setImportPreview(res)
    } catch {
      setImportPreview({ ok: false, error: '读取备份文件失败。', duplicateCount: 0, newCount: 0 })
    }
  }

  return (
    <section id="page-log" className="wrap single">
      <div className="trail" style={{ marginBottom: 10 }}>
        <Icon name="slope" />
        <span>复盘记录</span>
        {latest && (
          <>
            <span className="trail-slash">/</span>
            <span className="trail-muted">{latest.lessonShortTitle}</span>
          </>
        )}
      </div>
      <h1>下一趟练什么？</h1>

      {!storageWritable && (
        <div className="callout-warn" style={{ marginBottom: 18 }} role="status" id="log-storage-warning">
          <strong>本地存储不可用：</strong>
          {storageError ?? '浏览器禁止写入本地存储或空间不足。'} 你可以查看本次建议，但<strong>离开或刷新页面后记录可能丢失</strong>，此处不虚报保存成功。
        </div>
      )}

      <div aria-live="polite" id="log-latest-recommendation">
        {!latest ? (
          <div className="card card-pad stack-md" id="log-empty-state">
            <h2>还没记过这一趟</h2>
            <p style={{ color: 'var(--quiet)', fontSize: 16, lineHeight: 1.7 }}>
              打开一张雪场卡。滑完在安全位置停稳后，选最接近的结果（也可以选“没看清”），下一趟就有了有原因的观察重点。
            </p>
            <div>
              <button
                type="button"
                id="log-empty-open-card"
                className="action"
                onClick={() => onOpenSnow('D2')}
              >
                <span>打开首张雪场卡（弯形与控速）</span>
                <Icon name="arrow" />
              </button>
            </div>
          </div>
        ) : safety.paused ? (
          <article className="card result-card" style={{ borderLeft: '5px solid var(--danger-border)' }}>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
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
            <div className="result-reason-box">
              <div>
                <strong>暂停说明：</strong>
                {safety.recoveryHint}
              </div>
              <div>
                <strong>规则版本：</strong>
                <span className="mono">{latest.ruleVersion}</span>
              </div>
            </div>
            <div className="result-actions">
              <button
                type="button"
                id="log-pause-resume-btn"
                className="action danger"
                onClick={() => onOpenSafetyResume(safety.triggerLog?.lessonId ?? latest.lessonId)}
              >
                <span>查看恢复练习的条件</span>
                <Icon name="arrow" />
              </button>
              <button
                type="button"
                className="action secondary"
                onClick={() => onOpenLesson('B4')}
              >
                <span>看“钟摆与定点停板”预习</span>
                <Icon name="next" />
              </button>
            </div>
          </article>
        ) : latest.resultKind === 'unsafe' ? (() => {
          const resumeId = safetyRecovery?.lessonId ?? latest.lessonId
          const resumeItem = byId.get(resumeId)
          const resumeBlocked = !isOnline && !offlineMap[resumeId]?.verified
          return (
            <article className="card result-card" style={{ borderLeft: '5px solid var(--ok-ink)' }}>
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span className="badge badge-ok">
                  <Icon name="check" />
                  已确认恢复
                </span>
                <small>
                  {safetyRecovery ? `恢复时间 ${formatLogTime(safetyRecovery.at)}` : '安全暂停已解除'}
                </small>
              </div>
              <h2 id="log-rec-headline">已确认恢复练习条件，可重新开始</h2>
              <p className="result-detail" id="log-rec-detail">
                上次（{latest.lessonShortTitle}）曾因“{latest.resultLabel}”触发暂停，该条记录仍完整保留在下方历史中。请从基础提示开始，在熟悉、开阔的缓坡谨慎滑行。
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
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <small>
                  上一趟 · {latest.lessonShortTitle} · {latest.resultLabel}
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
                  <span className="badge badge-warn">建议请教练观察</span>
                )}
              </div>

              <h2 id="log-rec-headline">{rec.headline}</h2>
              <p className="result-detail" id="log-rec-detail">
                {rec.detail}
              </p>

              <div className="result-reason-box">
                <div>
                  <strong>推荐原因：</strong>
                  {rec.reason}
                </div>
                <div>
                  <strong>适用条件：</strong>
                  {rec.condition}
                </div>
                <div style={{ fontSize: 12 }}>
                  课程 <span className="mono">{latest.lessonId} v{latest.lessonVersion}</span> · 规则{' '}
                  <span className="mono">{latest.ruleVersion}</span>
                  {declined ? ' · 你已选择先留在当前课' : ''}
                </div>
              </div>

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
                          ? `《${targetItem.shortTitle}》（需联网 · 未离线保存）`
                          : isOptionalMove
                            ? `自行查看《${targetItem.shortTitle}》`
                            : `回到《${targetItem.shortTitle}》`}
                      </span>
                      <Icon name="arrow" />
                    </button>
                    {targetOfflineBlocked && (
                      <small style={{ color: 'var(--warn-ink)' }}>
                        下一课尚未离线保存，联网后即可打开；你仍可以重看当前已保存的练习卡。
                      </small>
                    )}
                    <button
                      type="button"
                      id="log-stay-current-btn"
                      className="action secondary"
                      disabled={currentOfflineBlocked}
                      onClick={() => onDeclineProgression(latest.id, latest.lessonId)}
                    >
                      <span>
                        {currentOfflineBlocked
                          ? `当前课《${latest.lessonShortTitle}》需联网`
                          : `先留在《${latest.lessonShortTitle}》继续练`}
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
                        ? `《${latest.lessonShortTitle}》（需联网 · 未离线保存）`
                        : '看下一趟练习卡'}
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
                    看看教材怎么说 ↗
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
                      <span className="mono" style={{ color: 'var(--quiet)', minWidth: 88 }}>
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
                          当时建议：{entry.recommendation.headline}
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
                            撤销这趟
                          </button>
                        )}
                      </div>
                    </div>

                    {expanded && (
                      <div className="log-snapshot">
                        <div>
                          <strong>当时建议：</strong>
                          {entry.recommendation.detail}
                        </div>
                        <div>
                          <strong>原因：</strong>
                          {entry.recommendation.reason}
                        </div>
                        <div>
                          <strong>适用条件：</strong>
                          {entry.recommendation.condition}
                        </div>
                        <div className="mono" style={{ color: 'var(--quiet)' }}>
                          记录编号 {entry.id} · 课程 {entry.lessonId} v{entry.lessonVersion} · 规则{' '}
                          {entry.ruleVersion}
                        </div>
                        <div>
                          <button
                            type="button"
                            className="link-btn"
                            style={{ minHeight: 36 }}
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
          ? '记录仅保存在这个浏览器里，无需注册，不会在后台上传个人视频、教材或练习记录。清理浏览器存储或换设备可能丢失记录。'
          : '浏览器未开放本地存储，当前记录仅在本页会话中有效，刷新或关闭后可能丢失。'}
      </p>

      <details className="meta-details data-mgmt" id="log-data-mgmt">
        <summary>
          <span>记录与离线数据管理（已离线保存 {savedCount} / 6 课）</span>
          <Icon name="next" />
        </summary>

        <div className="stack-md" style={{ padding: '10px 0 18px', borderTop: '1px solid var(--surface-tint)' }}>
          <div>
            <h3 style={{ fontSize: 15, marginBottom: 4 }}>已保存的离线课程</h3>
            <small>练习记录与教材缓存分开管理。清理浏览器缓存不会删除练习记录。</small>
            <div className="mgmt-list">
              {catalog.lessons.map((item) => {
                const off = offlineMap[item.id]
                return (
                  <div key={item.id} className="offline-row">
                    <div>
                      <strong>
                        {item.id} · {item.shortTitle}
                      </strong>
                      <small style={{ display: 'block' }}>
                        {off?.withdrawn
                          ? '已撤回'
                          : off?.verified
                            ? `已离线保存 · v${off.version} · 约 ${formatBytes(off.bytes ?? item.bytes)}${off.updateAvailable ? `（可更新至 v${off.latestVersion}）` : ''}`
                            : `未保存 · 约 ${formatBytes(item.bytes)}`}
                      </small>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      {off?.verified ? (
                        <>
                          {off.updateAvailable && isOnline && (
                            <button
                              type="button"
                              className="undo-btn"
                              onClick={() => onOpenSaveOffline(item)}
                            >
                              更新
                            </button>
                          )}
                          <button
                            type="button"
                            className="expand-btn"
                            onClick={() => onRemoveOffline(item.id)}
                          >
                            移除
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="undo-btn"
                          disabled={!isOnline || off?.withdrawn}
                          onClick={() => onOpenSaveOffline(item)}
                        >
                          保存
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="mgmt-buttons">
              <button
                type="button"
                id="log-reconcile-cache-btn"
                className="action outline compact"
                onClick={onReconcileOffline}
              >
                重新核对离线缓存
              </button>
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--surface-tint)', paddingTop: 14 }}>
            <h3 style={{ fontSize: 15, marginBottom: 4 }}>导出与导入练习记录</h3>
            <small>主动备份到本机 JSON 文件，换设备时可重新导入。</small>
            <div className="mgmt-buttons">
              <button
                type="button"
                id="log-export-btn"
                className="action secondary compact"
                disabled={logs.length === 0}
                onClick={handleExport}
              >
                导出记录 (JSON)
              </button>
              <button
                type="button"
                id="log-import-btn"
                className="action outline compact"
                onClick={() => importInputRef.current?.click()}
              >
                导入记录 (JSON)
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void handlePickImport(file)
                  e.target.value = ''
                }}
              />
            </div>

            {importPreview && (
              <div style={{ marginTop: 12 }}>
                {!importPreview.ok || !importPreview.bundle ? (
                  <div className="callout-danger" role="status">
                    {importPreview.error}
                  </div>
                ) : (
                  <div className="callout-info stack-sm">
                    <div>
                      <strong>准备导入 {importPreview.bundle.logs.length} 条记录</strong>
                      （新增 {importPreview.newCount} 条，重复 {importPreview.duplicateCount} 条）
                    </div>
                    {importPreview.conflictWarning && (
                      <div style={{ fontSize: 13 }}>{importPreview.conflictWarning}</div>
                    )}
                    <div className="mgmt-buttons" style={{ marginTop: 4 }}>
                      <button
                        type="button"
                        className="action compact"
                        onClick={() => {
                          onImportLogs('merge', importPreview.bundle!)
                          setImportPreview(null)
                        }}
                      >
                        合并导入（保留本机重复项）
                      </button>
                      <button
                        type="button"
                        className="action outline compact"
                        onClick={() => {
                          onImportLogs('replace', importPreview.bundle!)
                          setImportPreview(null)
                        }}
                      >
                        覆盖导入
                      </button>
                      <button
                        type="button"
                        className="link-btn"
                        style={{ minHeight: 40 }}
                        onClick={() => setImportPreview(null)}
                      >
                        取消
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ borderTop: '1px solid var(--surface-tint)', paddingTop: 14 }}>
            <h3 style={{ fontSize: 15, marginBottom: 4 }}>清除本机数据</h3>
            <small>删除全部练习记录、本地偏好与离线缓存，并回到首次使用状态。</small>
            <div className="mgmt-buttons">
              <button
                type="button"
                id="log-clear-all-btn"
                className="link-btn danger-link"
                onClick={onOpenClearModal}
              >
                清除本机全部数据…
              </button>
            </div>
          </div>
        </div>
      </details>
    </section>
  )
}
