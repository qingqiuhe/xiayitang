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
      title={step === 1 ? '在这段缓坡上，能随时安全停住吗？' : '前刃和后刃能连续转弯吗？'}
      onClose={handleClose}
      id="onboarding-modal"
    >
      {step === 1 ? (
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
            <span>不确定，先看预习</span>
            <Icon name="next" />
          </button>
          <button
            type="button"
            id="onboard-stop-no"
            className="pick-btn"
            onClick={() => handleStop('no')}
          >
            <span>还不能，先看预习</span>
            <Icon name="next" />
          </button>
        </div>
      ) : (
        <>
          <div className="pick-list">
            <button
              type="button"
              id="onboard-link-yes"
              className="pick-btn"
              onClick={() => handleLink('yes')}
            >
              <span>能连续转弯</span>
              <Icon name="next" />
            </button>
            <button
              type="button"
              id="onboard-link-no"
              className="pick-btn"
              onClick={() => handleLink('no')}
            >
              <span>还在练单个弯与衔接</span>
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

      <div className="row-end">
        <button type="button" id="onboard-skip-btn" className="link-btn" onClick={handleClose}>
          跳过
        </button>
      </div>
    </AppDialog>
  )
}
