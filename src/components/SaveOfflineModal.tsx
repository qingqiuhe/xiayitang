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
        当前浏览器环境不支持离线缓存（需使用 HTTPS 或受支持的现代浏览器）。为避免误报，本课不会标记为“已离线保存”。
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
          <div className="row" style={{ gap: 6, marginBottom: 4 }}>
            <span className="badge badge-ok">
              <Icon name="check" />
              离线副本可用
            </span>
          </div>
          当前处于离线状态，已验证本课离线副本可用；如需重新校验或更新请联网。
        </div>
      ) : (
        <>
          {offlineUnverified && (
            <div className="callout-warn" role="status" id="save-offline-offline-warn">
              当前处于离线状态，请联网后再保存到雪场卡。
            </div>
          )}
          <div className="callout-info">
            <strong>预计下载大小：{formatBytes(estimate.totalBytes)}</strong>
            <div style={{ fontSize: 13, marginTop: 4, color: 'var(--quiet)' }}>
              本课课程包约 {formatBytes(estimate.lessonBytes)}
              {estimate.audioCount > 0
                ? `（含 ${estimate.audioCount} 段讲解语音 ${formatBytes(estimate.audioBytes)}）`
                : ''}
              {estimate.shellAlreadyCached
                ? '（应用框架已缓存，无需重复下载）'
                : ` + 应用框架约 ${formatBytes(estimate.shellBytes)}（仅首次）`}
            </div>
          </div>
        </>
      )}

      <div className="dialog-topic">包含以下内容（断网后可读）</div>
      <ul className="bullet-list">
        {estimate.includes.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <div className="dialog-topic">不包含以下媒体</div>
      <ul className="bullet-list" style={{ color: 'var(--quiet)' }}>
        {estimate.excludes.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      {!hasSeenLossNotice && (
        <div className="callout-warn" style={{ fontSize: 13 }}>
          提示：清理浏览器缓存、切换隐私模式或更换设备可能导致离线副本或练习记录丢失。练习记录与教材缓存分开管理，清除缓存不会删除记录。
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
              ? '当前离线 · 已有可用副本'
              : offlineUnverified
                ? '当前离线 · 请联网保存'
                : saving
                  ? '正在下载并校验读取…'
                  : estimate.isUpdate
                    ? '校验并更新离线副本'
                    : '确认保存并校验'}
          </span>
          <Icon name={offlineVerified ? 'check' : !isOnline ? 'offline' : saving ? 'refresh' : 'download'} />
        </button>
        <button
          type="button"
          className="action secondary center"
          disabled={saving}
          onClick={onClose}
        >
          {isOnline ? '暂不保存' : '关闭'}
        </button>
      </div>
      <small>下载完成后会自动读回校验必需资源，确认可读后才会显示“已离线保存”。</small>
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
      ? `更新离线课程：${item.shortTitle}`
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
