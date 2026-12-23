import { useState } from 'react'
import type { LessonCatalogItem, SafetyStatus } from '../types/domain.ts'
import { AppDialog } from './AppDialog.tsx'
import { Icon } from './Icons.tsx'

interface SafetyResumeModalProps {
  open: boolean
  safety: SafetyStatus
  targetLesson: LessonCatalogItem
  onConfirmResume: (lessonId: LessonCatalogItem['id']) => void
  onClose: () => void
}

function SafetyResumeBody({
  safety,
  targetLesson,
  onConfirmResume,
  onClose,
}: Omit<SafetyResumeModalProps, 'open'>) {
  const [checkedTerrain, setCheckedTerrain] = useState(false)
  const [checkedStop, setCheckedStop] = useState(false)
  const [checkedPrereqs, setCheckedPrereqs] = useState(false)

  const allChecked = checkedTerrain && checkedStop && checkedPrereqs

  return (
    <>
      <div className="callout-danger">
        <strong>暂停原因：</strong>
        {safety.reason}
      </div>

      <div className="check-list">
        <label className="check-row">
          <input
            type="checkbox"
            id="resume-check-terrain"
            checked={checkedTerrain}
            onChange={(e) => setCheckedTerrain(e.target.checked)}
          />
          <span>
            <strong>1. 场地适合：</strong>
            熟悉、开放、压过雪的开阔缓坡，视线良好。
          </span>
        </label>

        <label className="check-row">
          <input
            type="checkbox"
            id="resume-check-stop"
            checked={checkedStop}
            onChange={(e) => setCheckedStop(e.target.checked)}
          />
          <span>
            <strong>2. 能安全停住：</strong>
            已在安全区域或现场教练确认下，两侧都能随时控速停住。
          </span>
        </label>

        <label className="check-row">
          <input
            type="checkbox"
            id="resume-check-prereqs"
            checked={checkedPrereqs}
            onChange={(e) => setCheckedPrereqs(e.target.checked)}
          />
          <span>
            <strong>3. 符合前置条件（{targetLesson.shortTitle}）：</strong>
            {targetLesson.prereqShortHint}
          </span>
        </label>
      </div>

      <div className="dialog-footer">
        <button
          type="button"
          id="confirm-safety-resume-btn"
          className="action"
          disabled={!allChecked}
          onClick={() => onConfirmResume(targetLesson.id)}
        >
          <span>恢复查看雪场卡</span>
          <Icon name="check" />
        </button>
        <button type="button" className="action secondary center" onClick={onClose}>
          保持暂停
        </button>
      </div>
      <small>不替代现场教练与雪道安全判断。</small>
    </>
  )
}

export function SafetyResumeModal({
  open,
  safety,
  targetLesson,
  onConfirmResume,
  onClose,
}: SafetyResumeModalProps) {
  return (
    <AppDialog
      open={open}
      title="恢复练习前，请逐项确认"
      onClose={onClose}
      id="safety-resume-modal"
    >
      {open && (
        <SafetyResumeBody
          key={safety.triggerLog?.id ?? 'x'}
          safety={safety}
          targetLesson={targetLesson}
          onConfirmResume={onConfirmResume}
          onClose={onClose}
        />
      )}
    </AppDialog>
  )
}
