import { useEffect, useMemo, useRef, useState } from 'react'
import { checkLocalVideoVersion, shouldStopOrLoopClip, type VideoVersionCheck } from '../engine/videoGuard.ts'
import type { VideoClipSpec } from '../types/domain.ts'
import { AppDialog } from './AppDialog.tsx'

export interface LocalVideoSession {
  url: string
  filename: string
  duration: number | null
}

interface VideoModalProps {
  open: boolean
  clip: VideoClipSpec | null
  videoSession: LocalVideoSession | null
  onSelectLocalVideo: (file: File) => void
  onUpdateDuration: (duration: number) => void
  onClose: () => void
}

export function VideoModal({
  open,
  clip,
  videoSession,
  onSelectLocalVideo,
  onUpdateDuration,
  onClose,
}: VideoModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [slow, setSlow] = useState(false)
  const [looping, setLooping] = useState(false)
  const [overrideForUrl, setOverrideForUrl] = useState<string | null>(null)
  const [errorForUrl, setErrorForUrl] = useState<{ url: string; message: string } | null>(null)
  const loopingRef = useRef(false)

  useEffect(() => {
    loopingRef.current = looping
  }, [looping])

  const manualOverride = Boolean(videoSession && overrideForUrl === videoSession.url)
  const loadError =
    videoSession && errorForUrl && errorForUrl.url === videoSession.url
      ? errorForUrl.message
      : null

  const hasVerifiedClip =
    clip?.status === 'verified_local' && clip.startSec !== undefined && clip.endSec !== undefined

  const check: VideoVersionCheck | null = useMemo(() => {
    if (!videoSession || !clip || videoSession.duration === null) return null
    return checkLocalVideoVersion(clip, videoSession.filename, videoSession.duration)
  }, [videoSession, clip])

  // Pause & reset playback whenever modal closes
  useEffect(() => {
    if (!open && videoRef.current) {
      videoRef.current.pause()
    }
  }, [open])

  // High-precision clip boundary watcher (50ms polling keeps stop error well under 0.5s)
  useEffect(() => {
    if (!open || !hasVerifiedClip || !clip || !videoSession) return
    const startSec = clip.startSec!
    const endSec = clip.endSec!
    const activeClipControl = check?.canAutoSeek || manualOverride
    if (!activeClipControl) return

    const timer = window.setInterval(() => {
      const v = videoRef.current
      if (!v || v.paused) return
      if (shouldStopOrLoopClip(v.currentTime, endSec, 0.05)) {
        if (loopingRef.current) {
          v.currentTime = startSec
        } else {
          v.pause()
          v.currentTime = endSec
        }
      }
    }, 50)

    return () => window.clearInterval(timer)
  }, [open, hasVerifiedClip, clip, videoSession, check?.canAutoSeek, manualOverride])

  const seekAndPlay = () => {
    const v = videoRef.current
    if (!v || !clip || clip.startSec === undefined) return
    v.playbackRate = slow ? 0.75 : 1
    v.currentTime = clip.startSec
    v.play().catch(() => {
      // Autoplay may be blocked by browser policy; user can click native play.
    })
  }

  const handleClose = () => {
    if (videoRef.current) {
      videoRef.current.pause()
    }
    onClose()
  }

  if (!clip) return null

  return (
    <AppDialog
      open={open}
      title={clip.title}
      onClose={handleClose}
      wide={hasVerifiedClip}
      id="video-modal"
    >
      {hasVerifiedClip ? (
        <>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="badge badge-info">{clip.footageType ?? '室内讲解'}</span>
            {clip.timeLabel && <span className="badge badge-neutral mono">{clip.timeLabel}</span>}
            {clip.footageType === '室内讲解' && (
              <small>注：室内拆解示意，非雪上示范</small>
            )}
          </div>

          {videoSession ? (
            <>
              <video
                ref={videoRef}
                id="clip-video-player"
                className="video-player"
                src={videoSession.url}
                playsInline
                preload="metadata"
                controls
                aria-label={`${clip.lessonLabel} ${clip.title}`}
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget
                  onUpdateDuration(v.duration)
                  const result = checkLocalVideoVersion(clip, videoSession.filename, v.duration)
                  setErrorForUrl(null)
                  if (result.canAutoSeek && clip.startSec !== undefined) {
                    v.playbackRate = slow ? 0.75 : 1
                    v.currentTime = clip.startSec
                    v.play().catch(() => {})
                  }
                }}
                onPlay={(e) => {
                  const v = e.currentTarget
                  const active = check?.canAutoSeek || manualOverride
                  if (!active || clip.startSec === undefined || clip.endSec === undefined) return
                  if (v.currentTime >= clip.endSec - 0.05 || v.currentTime < clip.startSec - 0.3) {
                    v.currentTime = clip.startSec
                  }
                }}
                onError={() => {
                  setErrorForUrl({
                    url: videoSession.url,
                    message: '无法读取这份本机视频文件，请确认格式为浏览器支持的 MP4 并重新选择。',
                  })
                }}
              />

              <div className="video-tools">
                <span className="mono" style={{ marginRight: 'auto', color: 'var(--quiet)' }}>
                  {videoSession.filename}
                </span>
                <button
                  type="button"
                  id="video-replay-btn"
                  className="tool-btn"
                  disabled={!check?.canAutoSeek && !manualOverride}
                  onClick={seekAndPlay}
                >
                  重播这段
                </button>
                <button
                  type="button"
                  id="video-slow-btn"
                  className={`tool-btn${slow ? ' is-on' : ''}`}
                  aria-pressed={slow}
                  onClick={() => {
                    const next = !slow
                    setSlow(next)
                    if (videoRef.current) videoRef.current.playbackRate = next ? 0.75 : 1
                  }}
                >
                  0.75 倍速
                </button>
                <button
                  type="button"
                  id="video-loop-btn"
                  className={`tool-btn${looping ? ' is-on' : ''}`}
                  aria-pressed={looping}
                  disabled={!check?.canAutoSeek && !manualOverride}
                  onClick={() => {
                    const next = !looping
                    setLooping(next)
                    if (next && videoRef.current?.paused) seekAndPlay()
                  }}
                >
                  循环
                </button>
              </div>
            </>
          ) : (
            <div className="video-placeholder" id="video-missing-placeholder">
              <strong>未随公开版打包视频文件</strong>
              <p>
                出于版权与离线体积考虑，教学视频需保存在你的本机。选择匹配的人声版 MP4 后，将自动从{' '}
                <span className="mono">{clip.timeLabel}</span> 播放并在结束时停止，仅在本机播放、不上传。
              </p>
              <button
                type="button"
                id="video-choose-primary"
                className="action compact"
                onClick={() => fileInputRef.current?.click()}
              >
                选择本机视频文件
              </button>
            </div>
          )}

          {loadError && (
            <div className="callout-warn" role="status" id="video-error-box">
              {loadError}
            </div>
          )}

          {check && !loadError && (
            <div
              className={check.status === 'matched' ? 'callout-ok' : 'callout-warn'}
              role="status"
              id="video-version-status"
            >
              <div>{check.message}</div>
              {check.status === 'filename_mismatch' && !manualOverride && (
                <button
                  type="button"
                  id="video-confirm-override"
                  className="link-btn"
                  onClick={() => {
                    setOverrideForUrl(videoSession?.url ?? null)
                    window.setTimeout(seekAndPlay, 0)
                  }}
                >
                  我已确认是同一剪辑，定位到 {clip.timeLabel?.split('–')[0]?.trim()}
                </button>
              )}
            </div>
          )}

          <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
            <button
              type="button"
              id="video-choose-btn"
              className="link-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              {videoSession ? '更换本机视频' : '选择本机视频'}
            </button>
            <small>{clip.scope}</small>
          </div>

          <input
            ref={fileInputRef}
            id="video-file-input"
            type="file"
            accept="video/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onSelectLocalVideo(file)
              e.target.value = ''
            }}
          />
        </>
      ) : (
        <div className="callout-info" id="video-pending-notice">
          <strong>暂未绑定经核对的视频片段</strong>
          <p style={{ marginTop: 6 }}>{clip.summary}</p>
        </div>
      )}

      {hasVerifiedClip && (
        <>
          <div className="dialog-topic">片段中文摘要（无视频也可阅读）</div>
          <p>{clip.summary}</p>
        </>
      )}

      {clip.cueDistinctionNote && (
        <div className="callout-warn">{clip.cueDistinctionNote}</div>
      )}

      <div className="dialog-topic">来源信息</div>
      <p style={{ fontSize: 13, color: 'var(--quiet)' }}>
        {clip.author ? `作者：${clip.author} · ` : ''}
        {clip.sourceVersion ?? clip.lessonLabel}
        {clip.expectedFilenameHint ? `（核对文件名参考：${clip.expectedFilenameHint}）` : ''}
      </p>
    </AppDialog>
  )
}
