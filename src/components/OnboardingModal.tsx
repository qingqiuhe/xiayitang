import { useState } from 'react'
import type { OnboardingLinkAnswer, OnboardingStopAnswer } from '../types/domain.ts'
import { AppDialog } from './AppDialog.tsx'
import { Icon } from './Icons.tsx'

interface OnboardingModalProps {
  open: boolean
  onComplete: (canStop: OnboardingStopAnswer, canLinkTurns: OnboardingLinkAnswer) => void
  onSkip: () => void
}

export function OnboardingModal({ open, onComplete, onSkip }: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2>(1)

  const handleStop = (answer: 'yes' | 'no' | 'unsure') => {
    if (answer === 'yes') {
      setStep(2)
    } else {
      setStep(1)
      onComplete(answer, null)
    }
  }

  const handleLink = (answer: 'yes' | 'no') => {
    setStep(1)
    onComplete('yes', answer)
  }

  const handleClose = () => {
    setStep(1)
    onSkip()
  }

  return (
    <AppDialog
      open={open}
      title={step === 1 ? '开始前先确认一件事' : '再确认一步'}
      onClose={handleClose}
      id="onboarding-modal"
    >
      <small>仅用于为你排好首页推荐，不记录位置也不做水平认证。你随时可以跳过。</small>

      {step === 1 ? (
        <>
          <p style={{ fontSize: 18, fontWeight: 680 }}>
            在这段熟悉的缓坡上，能按自己的意愿安全停住吗？
          </p>
          <div className="pick-list">
            <button
              type="button"
              id="onboard-stop-yes"
              className="pick-btn"
              onClick={() => handleStop('yes')}
            >
              <span>能，两侧都能随时停住</span>
              <Icon name="next" />
            </button>
            <button
              type="button"
              id="onboard-stop-unsure"
              className="pick-btn"
              onClick={() => handleStop('unsure')}
            >
              <span className="pick-btn-text">
                <span>不确定</span>
                <span className="pick-btn-sub">只看基础预习与现场指导建议</span>
              </span>
              <Icon name="next" />
            </button>
            <button
              type="button"
              id="onboard-stop-no"
              className="pick-btn"
              onClick={() => handleStop('no')}
            >
              <span className="pick-btn-text">
                <span>还不能</span>
                <span className="pick-btn-sub">只看基础预习与现场指导建议</span>
              </span>
              <Icon name="next" />
            </button>
          </div>
        </>
      ) : (
        <>
          <p style={{ fontSize: 18, fontWeight: 680 }}>
            前刃和后刃能接起来连续转弯吗？
          </p>
          <div className="pick-list">
            <button
              type="button"
              id="onboard-link-yes"
              className="pick-btn"
              onClick={() => handleLink('yes')}
            >
              <span className="pick-btn-text">
                <span>能连续转弯</span>
                <span className="pick-btn-sub">进入连续转弯的练习</span>
              </span>
              <Icon name="next" />
            </button>
            <button
              type="button"
              id="onboard-link-no"
              className="pick-btn"
              onClick={() => handleLink('no')}
            >
              <span className="pick-btn-text">
                <span>还不能，或还不稳定</span>
                <span className="pick-btn-sub">先看单个弯与衔接</span>
              </span>
              <Icon name="next" />
            </button>
          </div>
          <button
            type="button"
            className="link-btn"
            onClick={() => setStep(1)}
          >
            返回上一题
          </button>
        </>
      )}

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" id="onboard-skip-btn" className="link-btn" onClick={handleClose}>
          跳过，先浏览课程
        </button>
      </div>
    </AppDialog>
  )
}
