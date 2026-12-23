import { useEffect, useState } from 'react'
import {
  estimateLessonSave,
  formatBytes,
  type OfflineSaveEstimate,
} from '../engine/offline.ts'
import type { LessonCatalogItem, OfflineLessonStatus } from '../types/domain.ts'
import { AppDialog } from './AppDialog.tsx'
import { Icon } from './Icons.tsx'

interface SaveOfflineModalProps {
  open: boolean
  item: LessonCatalogItem | null
  currentStatus?: OfflineLessonStatus
  isOnline: boolean
  saving: boolean
  error: string | null
  hasSeenLossNotice: boolean
  onConfirmSave: (item: LessonCatalogItem) => void
  onClose: () => void
}

interface SaveOfflineBodyProps {
  item: LessonCatalogItem
  currentStatus?: OfflineLessonStatus
  isOnline: boolean
  saving: boolean
  error: string | null
  hasSeenLossNotice: boolean
  onConfirmSave: (item: LessonCatalogItem) => void
  onClose: () => void
}

function SaveOfflineBody({
  item,
  currentStatus,
  isOnline,
  saving,
  error,
  hasSeenLossNotice,
  onConfirmSave,
  onClose,
}: SaveOfflineBodyProps) {
  const [estimate, setEstimate] = useState<OfflineSaveEstimate | null>(null)

  useEffect(() => {
    let cancelled = false
    estimateLessonSave(item, currentStatus).then((res) => {
      if (!cancelled) setEstimate(res)
    })
    return () => {
      cancelled = true
    }
  }, [item, currentStatus])

  if (!estimate) {
    return <p>正在计算离线包大小…</p>
  }

  if (!estimate.cacheSupported) {
    return (
      <div className="callout-warn" role="status">
        当前浏览器不支持离线缓存，本课不会标记为已离线保存。
      </div>
    )
  }

  const verified = Boolean(currentStatus?.verified)
  const offlineVerified = !isOnline && verified
  const offlineUnverified = !isOnline && !verified

  return (
    <>
      {offlineVerified ? (
        <div className="callout-info" role="status" id="save-offline-offline-verified">
          <div className="row gap-xs mb-xs">
            <span className="badge badge-ok">
              <Icon name="check" />
              离线可用
            </span>
          </div>
          当前离线，已验证副本可用；如需更新请联网。
        </div>
      ) : (
        <>
          {offlineUnverified && (
            <div className="callout-warn" role="status" id="save-offline-offline-warn">
              当前离线，请联网后再保存。
            </div>
          )}
          <div className="callout-info">
            <div className="dialog-kv">
              <strong>预计下载</strong>
              <span className="dialog-kv-val">{formatBytes(estimate.totalBytes)}</span>
            </div>
            <div className="text-muted mt-xs">
              课程包 {formatBytes(estimate.lessonBytes)}
              {estimate.audioCount > 0
                ? `（含 ${estimate.audioCount} 段语音 ${formatBytes(estimate.audioBytes)}）`
                : ''}
              {estimate.shellAlreadyCached
                ? ' · 应用框架已缓存'
                : ` + 框架 ${formatBytes(estimate.shellBytes)}`}
            </div>
          </div>
        </>
      )}

      <div className="dialog-topic">包含</div>
      <ul className="bullet-list">
        {estimate.includes.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <div className="dialog-topic">不含</div>
      <ul className="bullet-list text-quiet">
        {estimate.excludes.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      {!hasSeenLossNotice && (
        <div className="callout-warn text-muted">
          清理浏览器缓存、隐私模式或换设备可能清除离线副本；练习记录独立存储。
        </div>
      )}

      {error && (
        <div className="callout-danger" role="status" id="save-offline-error">
          {error}
        </div>
      )}

      <div className="dialog-footer">
        <button
          type="button"
          id="confirm-save-offline-btn"
          className="action"
          disabled={saving || !isOnline}
          onClick={() => onConfirmSave(item)}
        >
          <span>
            {offlineVerified
              ? '已有可用副本'
              : offlineUnverified
                ? '联网后保存'
                : saving
                  ? '正在保存并校验…'
                  : estimate.isUpdate
                    ? '更新'
                    : '保存'}
          </span>
          <Icon name={offlineVerified ? 'check' : !isOnline ? 'offline' : saving ? 'refresh' : 'download'} />
        </button>
        <button
          type="button"
          className="action secondary center"
          disabled={saving}
          onClick={onClose}
        >
          取消
        </button>
      </div>
    </>
  )
}

export function SaveOfflineModal({
  open,
  item,
  currentStatus,
  isOnline,
  saving,
  error,
  hasSeenLossNotice,
  onConfirmSave,
  onClose,
}: SaveOfflineModalProps) {
  const isUpdate = Boolean(item && currentStatus?.verified && currentStatus.updateAvailable)
  const title = item
    ? isUpdate
      ? `更新离线副本：${item.shortTitle}`
      : `保存到雪场卡：${item.shortTitle}`
    : ''

  return (
    <AppDialog open={open && Boolean(item)} title={title} onClose={onClose} id="save-offline-modal">
      {open && item && (
        <SaveOfflineBody
          key={`${item.id}-${isOnline ? 1 : 0}-${currentStatus?.verified ? 1 : 0}`}
          item={item}
          currentStatus={currentStatus}
          isOnline={isOnline}
          saving={saving}
          error={error}
          hasSeenLossNotice={hasSeenLossNotice}
          onConfirmSave={onConfirmSave}
          onClose={onClose}
        />
      )}
    </AppDialog>
  )
}
