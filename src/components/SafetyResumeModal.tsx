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

      <p>
        请逐项主动确认以下三个条件。只有全部确认后，才会解除上雪练习暂停（历史记录仍会保留）。
      </p>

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
            当前位于熟悉、开放、压过雪、开阔且人少的缓坡，视线良好。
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
            已在安全区域或现场教练确认下，能用前刃和后刃随时控制速度并安全停住。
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
            <strong>3. 符合课程前置条件（{targetLesson.shortTitle}）：</strong>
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
          <span>已全部确认，恢复查看雪场卡</span>
          <Icon name="check" />
        </button>
        <button type="button" className="action secondary center" onClick={onClose}>
          先保持暂停
        </button>
      </div>
      <small>本应用不判断某条雪道此时是否安全，也不替代现场教练评估。</small>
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
      title="恢复上雪练习前，请再次确认"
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
