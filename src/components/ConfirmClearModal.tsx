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
          <ul className="bullet-list">
            <li>
              <strong>{logCount} 条</strong>练习复盘记录及建议快照（不可恢复）
            </li>
            <li>
              <strong>{savedLessonCount} 节</strong>已离线课程包缓存
            </li>
            <li>起步问答结果、场地确认及安全恢复记录</li>
          </ul>
          <div className="dialog-footer">
            <button
              type="button"
              id="clear-step1-next"
              className="action danger center"
              onClick={() => setStep(2)}
            >
              继续清除
            </button>
            <button
              type="button"
              id="clear-cancel-btn"
              className="action secondary center"
              onClick={handleClose}
            >
              取消
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="callout-danger">
            <strong>最后确认：</strong>
            将永久删除本机 {logCount} 条记录和全部本地偏好，无法撤销。
          </div>
          <div className="dialog-footer">
            <button
              type="button"
              id="clear-step2-confirm"
              className="action danger center"
              onClick={handleConfirm}
            >
              彻底清除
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
