import { useRef, useState } from 'react'
import { formatBytes } from '../engine/offline.ts'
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
} from '../types/domain.ts'
import { Icon } from './Icons.tsx'

interface DataManagementPanelProps {
  catalog: LessonCatalog
  logs: readonly PracticeLog[]
  safetyRecovery: SafetyRecoveryRecord | null
  clearedUnsafeIds: readonly string[]
  offlineMap: Record<LessonId, OfflineLessonStatus>
  isOnline: boolean
  onOpenSaveOffline: (item: LessonCatalogItem) => void
  onRemoveOffline: (id: LessonId) => void
  onReconcileOffline: () => void
  onImportLogs: (mode: 'merge' | 'replace', parsed: NonNullable<ImportParseResult['bundle']>) => void
  onOpenClearModal: () => void
}

export function DataManagementPanel({
  catalog,
  logs,
  safetyRecovery,
  clearedUnsafeIds,
  offlineMap,
  isOnline,
  onOpenSaveOffline,
  onRemoveOffline,
  onReconcileOffline,
  onImportLogs,
  onOpenClearModal,
}: DataManagementPanelProps) {
  const [importPreview, setImportPreview] = useState<ImportParseResult | null>(null)
  const importInputRef = useRef<HTMLInputElement | null>(null)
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
    <details className="meta-details data-mgmt" id="log-data-mgmt">
      <summary>
        <span>记录与离线数据管理（已离线 {savedCount} / {PUBLISHED_LESSON_IDS.length} 课）</span>
        <Icon name="next" />
      </summary>

      <div className="meta-details-body stack-md">
        <div>
          <h3 className="text-md mb-xs">已保存的离线课程</h3>
          <div className="mgmt-list">
            {catalog.lessons.map((item) => {
              const off = offlineMap[item.id]
              return (
                <div key={item.id} className="offline-row">
                  <div>
                    <strong>
                      {item.id} · {item.shortTitle}
                    </strong>
                    <small className="block">
                      {off?.withdrawn
                        ? '已撤回'
                        : off?.verified
                          ? `已离线 · v${off.version} · ${formatBytes(off.bytes ?? item.bytes)}${off.updateAvailable ? `（可更新至 v${off.latestVersion}）` : ''}`
                          : `未保存 · ${formatBytes(item.bytes)}`}
                    </small>
                  </div>
                  <div className="row gap-xs">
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
              重新核对缓存
            </button>
          </div>
        </div>

        <div className="mgmt-section">
          <h3 className="text-md mb-xs">导出与导入</h3>
          <div className="mgmt-buttons">
            <button
              type="button"
              id="log-export-btn"
              className="action secondary compact"
              disabled={logs.length === 0}
              onClick={handleExport}
            >
              导出 JSON
            </button>
            <button
              type="button"
              id="log-import-btn"
              className="action outline compact"
              onClick={() => importInputRef.current?.click()}
            >
              导入 JSON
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
            <div className="mt-md">
              {!importPreview.ok || !importPreview.bundle ? (
                <div className="callout-danger" role="status">
                  {importPreview.error}
                </div>
              ) : (
                <div className="callout-info stack-sm">
                  <div>
                    <strong>准备导入 {importPreview.bundle.logs.length} 条</strong>
                    （新增 {importPreview.newCount}，重复 {importPreview.duplicateCount}）
                  </div>
                  {importPreview.conflictWarning && (
                    <div className="text-sm">{importPreview.conflictWarning}</div>
                  )}
                  <div className="mgmt-buttons mt-xs">
                    <button
                      type="button"
                      className="action compact"
                      onClick={() => {
                        onImportLogs('merge', importPreview.bundle!)
                        setImportPreview(null)
                      }}
                    >
                      合并导入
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

        <div className="mgmt-section">
          <h3 className="text-md mb-xs">清除本机数据</h3>
          <div className="mgmt-buttons">
            <button
              type="button"
              id="log-clear-all-btn"
              className="link-btn danger-link"
              onClick={onOpenClearModal}
            >
              清除全部数据…
            </button>
          </div>
        </div>
      </div>
    </details>
  )
}
