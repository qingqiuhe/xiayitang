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

  const handlePick = (resultId: string) => {
    if (lockedRef.current) return
    lockedRef.current = true
    onPickResult(resultId, submissionToken)
  }

  return (
    <AppDialog
      open={open && Boolean(lesson)}
      title={lesson?.reviewPrompt ?? ''}
      onClose={onClose}
      id="review-modal"
    >
      {open && lesson && (
        <>
          {terrainChangedPending && (
            <div className="callout-info text-sm">
              已标记换场地：本趟作为新场地第 1 次记录。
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

          <div className="row-end">
            <button type="button" id="review-cancel-btn" className="link-btn" onClick={onClose}>
              暂不记录
            </button>
          </div>
        </>
      )}
    </AppDialog>
  )
}
