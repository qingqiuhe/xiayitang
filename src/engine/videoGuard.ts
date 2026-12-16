import type { VideoClipSpec } from '../types/domain.ts'

export interface VideoVersionCheck {
  status: 'matched' | 'filename_mismatch' | 'too_short' | 'no_clip'
  canAutoSeek: boolean
  message: string
}

export function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

/**
 * Verifies whether a user-selected local video file matches the verified clip edition & duration.
 * Per PRD: never auto-seek when the selected file does not match the verified cut.
 */
export function checkLocalVideoVersion(
  clip: VideoClipSpec,
  filename: string,
  durationSec: number,
): VideoVersionCheck {
  if (clip.status !== 'verified_local' || clip.startSec === undefined || clip.endSec === undefined) {
    return {
      status: 'no_clip',
      canAutoSeek: false,
      message: '本课尚未绑定经核对的视频片段时间戳，暂不支持自动定位。',
    }
  }

  if (!Number.isFinite(durationSec) || durationSec < clip.endSec) {
    return {
      status: 'too_short',
      canAutoSeek: false,
      message: `这份视频时长不足 ${formatSec(clip.endSec)}（当前约 ${formatSec(Number.isFinite(durationSec) ? durationSec : 0)}），与已核对的剪辑版本不符，已取消自动定位。`,
    }
  }

  const lower = filename.toLowerCase()
  const tokens = clip.matchTokens ?? []
  const allMatch = tokens.every((t) => lower.includes(t.toLowerCase()))
  if (!allMatch) {
    return {
      status: 'filename_mismatch',
      canAutoSeek: false,
      message: `文件名“${filename}”与已核对版本（${clip.expectedFilenameHint ?? clip.sourceVersion ?? ''}）不一致。为避免引用错段，暂未自动跳转；如你确认是同一剪辑，可手动点击定位。`,
    }
  }

  return {
    status: 'matched',
    canAutoSeek: true,
    message: '已核对剪辑版本与时长，将自动定位到片段起点并在结束时停止。',
  }
}

/**
 * Computes whether playback has reached or passed the clip end (tight 0.05s lead tolerance
 * so start/stop error stays well within PRD's 0.5s requirement).
 */
export function shouldStopOrLoopClip(
  currentTime: number,
  endSec: number,
  toleranceSec: number = 0.05,
): boolean {
  return currentTime >= endSec - toleranceSec
}
