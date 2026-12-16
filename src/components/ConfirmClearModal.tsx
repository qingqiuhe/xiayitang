import { useState } from 'react'
import { AppDialog } from './AppDialog.tsx'

interface ConfirmClearModalProps {
  open: boolean
  logCount: number
  savedLessonCount: number
  onConfirmClear: () => void
  onClose: () => void
}

export function ConfirmClearModal({
  open,
  logCount,
  savedLessonCount,
  onConfirmClear,
  onClose,
}: ConfirmClearModalProps) {
  const [step, setStep] = useState<1 | 2>(1)

  const handleClose = () => {
    setStep(1)
    onClose()
  }

  const handleConfirm = () => {
    setStep(1)
    onConfirmClear()
  }

  return (
    <AppDialog
      open={open}
      title={step === 1 ? '清除本机所有数据？' : '请再次确认清除'}
      onClose={handleClose}
      id="confirm-clear-modal"
    >
      {step === 1 ? (
        <>
          <p>此操作仅影响当前浏览器里保存的记录与缓存，不会影响你设备上的其他文件。将清除以下内容：</p>
          <ul className="bullet-list">
            <li>
              <strong>{logCount} 条</strong>练习复盘记录及历史建议快照（清除后无法恢复，如需留存请先导出 JSON）
            </li>
            <li>
              <strong>{savedLessonCount} 节</strong>已离线保存的课程包缓存与离线标识
            </li>
            <li>首次使用问答结果、继续学习位置、已确认场地状态及安全暂停/恢复记录</li>
          </ul>
          <div className="callout-warn" style={{ fontSize: 14 }}>
            清除后应用将回到首次使用状态，并重新询问练习条件。
          </div>
          <div className="dialog-footer">
            <button
              type="button"
              id="clear-step1-next"
              className="action danger center"
              onClick={() => setStep(2)}
            >
              我已了解影响范围，继续
            </button>
            <button
              type="button"
              id="clear-cancel-btn"
              className="action secondary center"
              onClick={handleClose}
            >
              取消，保留数据
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="callout-danger">
            <strong>最后确认：</strong>
            即将永久删除本机 {logCount} 条练习记录和全部本地偏好，无法撤销。
          </div>
          <div className="dialog-footer">
            <button
              type="button"
              id="clear-step2-confirm"
              className="action danger center"
              onClick={handleConfirm}
            >
              确认彻底清除
            </button>
            <button
              type="button"
              id="clear-step2-cancel"
              className="action secondary center"
              onClick={handleClose}
            >
              取消
            </button>
          </div>
        </>
      )}
    </AppDialog>
  )
}
