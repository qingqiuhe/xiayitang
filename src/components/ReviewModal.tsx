import { useEffect, useRef } from 'react'
import type { LessonPack } from '../types/domain.ts'
import { AppDialog } from './AppDialog.tsx'
import { Icon } from './Icons.tsx'

interface ReviewModalProps {
  open: boolean
  lesson: LessonPack | null
  submissionToken: string
  terrainChangedPending: boolean
  onPickResult: (resultId: string, submissionToken: string) => void
  onClose: () => void
}

export function ReviewModal({
  open,
  lesson,
  submissionToken,
  terrainChangedPending,
  onPickResult,
  onClose,
}: ReviewModalProps) {
  const lockedRef = useRef(false)

  useEffect(() => {
    if (open) {
      lockedRef.current = false
    }
  }, [open, submissionToken])

  if (!lesson) return null

  const handlePick = (resultId: string) => {
    if (lockedRef.current) return
    lockedRef.current = true
    onPickResult(resultId, submissionToken)
  }

  return (
    <AppDialog open={open} title={lesson.reviewPrompt} onClose={onClose} id="review-modal">
      <small>选最接近的一项，点一次即完成记录。只记录观察结果，不给技术打分。也可以关闭不保存。</small>

      {terrainChangedPending && (
        <div className="callout-info" style={{ fontSize: 13 }}>
          已标记“换了场地”：本趟将作为新起点的第 1 次记录，不与上一趟累计连续次数。
        </div>
      )}

      <div className="pick-list">
        {lesson.rules.map((rule) => (
          <button
            key={rule.id}
            type="button"
            id={`review-pick-${rule.id}`}
            className={`pick-btn${rule.kind === 'unsafe' ? ' is-unsafe' : ''}`}
            onClick={() => handlePick(rule.id)}
          >
            <span className="pick-btn-text">
              <span>{rule.label}</span>
              {rule.sublabel && <span className="pick-btn-sub">{rule.sublabel}</span>}
            </span>
            <Icon name="next" />
          </button>
        ))}
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" id="review-cancel-btn" className="link-btn" onClick={onClose}>
          先不保存，关闭
        </button>
      </div>
    </AppDialog>
  )
}
