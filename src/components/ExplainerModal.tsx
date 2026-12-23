import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import {
  describeNoseDirection,
  normalizeDownhillDeg,
  sampleTrackPose,
} from '../engine/trackGeometry.ts'
import { cancelWebSpeech, useExplainerAudio } from '../hooks/useExplainerAudio.ts'
import { useReducedMotion } from '../hooks/useReducedMotion.ts'
import type { DiagramSpec, ExplainerSegment, ExplainerSpec } from '../types/domain.ts'
import { AppDialog } from './AppDialog.tsx'
import { ExplainerHud } from './ExplainerHud.tsx'
import { Icon } from './Icons.tsx'

interface ExplainerModalProps {
  open: boolean
  lessonId: string
  diagram: DiagramSpec | null
  explainer: ExplainerSpec | null
  onClose: () => void
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * Math.min(1, Math.max(0, f))
}

function easeInOut(f: number): number {
  const x = Math.min(1, Math.max(0, f))
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2
}

function findSegmentIndex(segments: readonly ExplainerSegment[], time: number): number {
  for (let i = 0; i < segments.length; i += 1) {
    if (time < segments[i].endSec) return i
  }
  return Math.max(0, segments.length - 1)
}

interface ExplainerBodyProps {
  lessonId: string
  diagram: DiagramSpec
  explainer: ExplainerSpec
}

function ExplainerBody({ lessonId, diagram, explainer }: ExplainerBodyProps) {
  const uid = useId().replace(/:/g, '')
  const pathARef = useRef<SVGPathElement | null>(null)
  const pathBRef = useRef<SVGPathElement | null>(null)
  const maskARef = useRef<SVGPathElement | null>(null)
  const drawBRef = useRef<SVGPathElement | null>(null)
  const boardARef = useRef<SVGGElement | null>(null)
  const boardBRef = useRef<SVGGElement | null>(null)
  const pulseBRef = useRef<SVGCircleElement | null>(null)
  const noseArrowRef = useRef<SVGGElement | null>(null)
  const compareArrowRef = useRef<SVGGElement | null>(null)
  const dirLabelRef = useRef<HTMLSpanElement | null>(null)

  const rafRef = useRef(0)
  const lastFrameRef = useRef(0)
  const timeRef = useRef(0)
  const snapSegIdxRef = useRef<number | null>(null)
  const lengthsRef = useRef<[number, number]>([0, 0])

  const [currentTime, setCurrentTime] = useState(0)
  const [snapSegment, setSnapSegment] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [slow, setSlow] = useState(false)
  const [looping, setLooping] = useState(false)

  const reducedMotion = useReducedMotion()
  const slowRef = useRef(false)
  const loopRef = useRef(false)
  const playingRef = useRef(false)
  const reducedRef = useRef(reducedMotion)

  useEffect(() => {
    slowRef.current = slow
  }, [slow])
  useEffect(() => {
    loopRef.current = looping
  }, [looping])
  useEffect(() => {
    playingRef.current = playing
  }, [playing])
  useEffect(() => {
    reducedRef.current = reducedMotion
  }, [reducedMotion])

  const {
    ttsAvailable,
    ttsEnabled,
    ttsRef,
    speechActiveRef,
    lastSpokenSegRef,
    waitingSpeech,
    setWaitingSpeech,
    audioNotice,
    toggleTts,
    speakSegment,
    resumeAudio,
    pauseAudio,
    stopAudio,
    disposeAudio,
    resetSegmentCursor,
    syncPlaybackRate,
  } = useExplainerAudio(explainer)

  const isAcrossSlope = (diagram.tracks[1].boardOrientation ?? 'tangent') === 'across_slope'

  const computeTrackT = useCallback(
    (time: number, spec: ExplainerSpec): number => {
      const idx = findSegmentIndex(spec.segments, time)
      const seg = spec.segments[idx]
      if (!seg) return 0
      if (reducedRef.current) return (seg.tStart + seg.tEnd) / 2
      const span = Math.max(0.001, seg.endSec - seg.startSec)
      const local = (time - seg.startSec) / span
      return lerp(seg.tStart, seg.tEnd, easeInOut(local))
    },
    [],
  )

  const paintAtTime = useCallback(
    (time: number) => {
      const pA = pathARef.current
      const pB = pathBRef.current
      if (!pA || !pB) return
      const t = computeTrackT(time, explainer)
      const orientA = diagram.tracks[0].boardOrientation ?? 'tangent'
      const orientB = diagram.tracks[1].boardOrientation ?? 'tangent'
      const poseA = sampleTrackPose(pA, t, orientA)
      const poseB = sampleTrackPose(pB, t, orientB)
      boardARef.current?.setAttribute('transform', poseA.transform)
      boardBRef.current?.setAttribute('transform', poseB.transform)
      if (pulseBRef.current) {
        pulseBRef.current.setAttribute('cx', poseB.x.toFixed(1))
        pulseBRef.current.setAttribute('cy', poseB.y.toFixed(1))
      }

      // Reveal left dashed trail via mask so its dash pattern stays intact during playback
      const [lenA, lenB] = lengthsRef.current
      if (maskARef.current && lenA > 0) {
        maskARef.current.style.strokeDashoffset = `${Math.max(0, lenA * (1 - t)).toFixed(1)}`
      }
      if (drawBRef.current && lenB > 0) {
        drawBRef.current.style.strokeDashoffset = `${Math.max(0, lenB * (1 - t)).toFixed(1)}`
      }

      const seg = explainer.segments[findSegmentIndex(explainer.segments, time)]
      const refDeg =
        orientB === 'across_slope' && seg?.noseDeg !== undefined
          ? seg.noseDeg
          : normalizeDownhillDeg(poseB.tangentDeg)
      const cmpDeg =
        orientA === 'across_slope' && seg?.compareNoseDeg !== undefined
          ? seg.compareNoseDeg
          : normalizeDownhillDeg(poseA.tangentDeg)
      noseArrowRef.current?.setAttribute('transform', `translate(90 10) rotate(${(refDeg - 90).toFixed(1)})`)
      compareArrowRef.current?.setAttribute('transform', `translate(90 10) rotate(${(cmpDeg - 90).toFixed(1)})`)
      if (dirLabelRef.current) {
        dirLabelRef.current.textContent = describeNoseDirection(refDeg)
      }
    },
    [diagram, explainer, computeTrackT],
  )

  const stopLoop = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
  }, [])

  const pausePlayback = useCallback(() => {
    stopLoop()
    playingRef.current = false
    setPlaying(false)
    pauseAudio()
  }, [stopLoop, pauseAudio])

  const startPlayback = useCallback(
    (fromTime?: number, keepSnap = false) => {
      stopLoop()
      if (typeof fromTime === 'number') {
        timeRef.current = Math.min(explainer.durationSec, Math.max(0, fromTime))
        resetSegmentCursor()
        setCurrentTime(timeRef.current)
        paintAtTime(timeRef.current)
      } else if (timeRef.current >= explainer.durationSec - 0.05) {
        timeRef.current = 0
        resetSegmentCursor()
        setCurrentTime(0)
        paintAtTime(0)
      }

      if (!keepSnap) {
        snapSegIdxRef.current = null
        setSnapSegment(false)
      }
      setPlaying(true)
      playingRef.current = true
      lastFrameRef.current = performance.now()

      const tick = (now: number) => {
        if (!playingRef.current) return
        const dt = Math.min(0.1, Math.max(0, (now - lastFrameRef.current) / 1000))
        lastFrameRef.current = now
        const rate = slowRef.current ? 0.75 : 1
        const curSegIdx = findSegmentIndex(explainer.segments, timeRef.current)
        const curSeg = explainer.segments[curSegIdx]

        let segScale = 1
        if (ttsRef.current && speechActiveRef.current && curSeg?.audioDurationSec) {
          const span = Math.max(0.001, curSeg.endSec - curSeg.startSec)
          if (curSeg.audioDurationSec > span) {
            segScale = span / curSeg.audioDurationSec
          }
        }
        let next = timeRef.current + dt * rate * segScale

        if (ttsRef.current && speechActiveRef.current && curSeg && next >= curSeg.endSec) {
          next = Math.max(timeRef.current, curSeg.endSec - 0.01)
          setWaitingSpeech(true)
        } else {
          setWaitingSpeech(false)
        }

        if (next >= explainer.durationSec) {
          if (loopRef.current) {
            next = 0
            resetSegmentCursor()
          } else {
            timeRef.current = explainer.durationSec
            setCurrentTime(explainer.durationSec)
            paintAtTime(explainer.durationSec)
            playingRef.current = false
            setPlaying(false)
            stopLoop()
            return
          }
        }

        if (snapSegIdxRef.current !== null) {
          const nextSegIdx = findSegmentIndex(explainer.segments, next)
          const nextSeg = explainer.segments[nextSegIdx]
          const naturalSpan = nextSeg ? (nextSeg.endSec - nextSeg.startSec) * 0.35 : 0
          if (
            nextSegIdx !== snapSegIdxRef.current ||
            !nextSeg ||
            next >= nextSeg.startSec + naturalSpan
          ) {
            snapSegIdxRef.current = null
            setSnapSegment(false)
          }
        }

        timeRef.current = next
        paintAtTime(next)
        setCurrentTime(next)

        if (ttsRef.current) {
          const seg = explainer.segments[findSegmentIndex(explainer.segments, next)]
          if (seg && lastSpokenSegRef.current !== seg.id && !speechActiveRef.current) {
            lastSpokenSegRef.current = seg.id
            speakSegment(seg)
          }
        }

        rafRef.current = requestAnimationFrame(tick)
      }

      if (ttsRef.current) {
        const seg = explainer.segments[findSegmentIndex(explainer.segments, timeRef.current)]
        if (seg) {
          lastSpokenSegRef.current = seg.id
          resumeAudio(seg)
        }
      }

      rafRef.current = requestAnimationFrame(tick)
    },
    [
      explainer,
      paintAtTime,
      stopLoop,
      resetSegmentCursor,
      ttsRef,
      speechActiveRef,
      lastSpokenSegRef,
      setWaitingSpeech,
      speakSegment,
      resumeAudio,
    ],
  )

  useLayoutEffect(() => {
    const pA = pathARef.current
    const pB = pathBRef.current
    if (pA && pB) {
      const lenA = pA.getTotalLength()
      const lenB = pB.getTotalLength()
      lengthsRef.current = [lenA, lenB]
      if (maskARef.current) {
        maskARef.current.style.strokeDasharray = `${lenA}`
        maskARef.current.style.strokeDashoffset = `${lenA}`
      }
      if (drawBRef.current) {
        drawBRef.current.style.strokeDasharray = `${lenB}`
        drawBRef.current.style.strokeDashoffset = `${lenB}`
      }
    }
    paintAtTime(0)
  }, [paintAtTime])

  useEffect(() => {
    const cleanup = () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
      playingRef.current = false
      disposeAudio()
    }
    if (!reducedMotion) {
      const id = window.setTimeout(() => startPlayback(0), 60)
      return () => {
        window.clearTimeout(id)
        cleanup()
      }
    }
    return cleanup
  }, [reducedMotion, startPlayback, disposeAudio])

  const jumpTo = useCallback(
    (sec: number, autoplayAfter = false, snapToTarget = false) => {
      const clamped = Math.min(explainer.durationSec, Math.max(0, sec))
      stopAudio()
      lastSpokenSegRef.current = null
      timeRef.current = clamped
      snapSegIdxRef.current = snapToTarget ? findSegmentIndex(explainer.segments, clamped) : null
      setSnapSegment(snapToTarget)
      setCurrentTime(clamped)
      paintAtTime(clamped)
      if (autoplayAfter || playingRef.current) {
        startPlayback(clamped, snapToTarget)
      }
    },
    [explainer, stopAudio, lastSpokenSegRef, paintAtTime, startPlayback],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (e.key === 'ArrowRight' && tag !== 'INPUT') {
        e.preventDefault()
        const idx = findSegmentIndex(explainer.segments, timeRef.current)
        const nextIdx = Math.min(explainer.segments.length - 1, idx + 1)
        jumpTo(explainer.segments[nextIdx].startSec, false, true)
      } else if (e.key === 'ArrowLeft' && tag !== 'INPUT') {
        e.preventDefault()
        const idx = findSegmentIndex(explainer.segments, timeRef.current)
        const prevIdx = Math.max(0, idx - 1)
        jumpTo(explainer.segments[prevIdx].startSec, false, true)
      } else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'INPUT') {
        e.preventDefault()
        if (playingRef.current) pausePlayback()
        else startPlayback()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [explainer, jumpTo, pausePlayback, startPlayback])

  const activeIdx = findSegmentIndex(explainer.segments, currentTime)
  const activeSeg = explainer.segments[activeIdx]
  const prevSeg = explainer.segments[Math.max(0, activeIdx - 1)]
  const segSpan = Math.max(0.001, activeSeg.endSec - activeSeg.startSec)
  const segFrac =
    reducedMotion || snapSegment
      ? 1
      : easeInOut(Math.min(1, Math.max(0, (currentTime - activeSeg.startSec) / (segSpan * 0.35))))

  const edgeTilt = lerp(prevSeg.edgeTilt, activeSeg.edgeTilt, segFrac)
  const frontWeight = Math.round(lerp(prevSeg.frontWeight, activeSeg.frontWeight, segFrac))
  const backWeight = 100 - frontWeight
  const progressPct = Math.min(100, Math.max(0, (currentTime / explainer.durationSec) * 100))

  const boardSymId = `exp-board-${uid}`
  const maskId = `exp-mask-a-${uid}`

  return (
    <>
      {(waitingSpeech || audioNotice) && (
        <div className="explainer-status-row" aria-live="polite">
          {waitingSpeech && <span className="badge badge-info">等待本句朗读完成…</span>}
          {audioNotice && (
            <span className="badge badge-warn" id="explainer-audio-notice">
              {audioNotice}
            </span>
          )}
        </div>
      )}

      <div
        className="explainer-stage"
        id="explainer-stage"
        data-lesson={lessonId}
        data-segment={String(activeIdx)}
        data-edge={activeSeg.edge}
        data-playing={String(playing)}
        data-tts={String(ttsEnabled)}
        data-slow={String(slow)}
      >
        <div className="explainer-stage-grid">
          <div className="explainer-canvas">
            <div className="explainer-canvas-top">
              <span className="explainer-phase-pill" id="explainer-active-phase">
                {activeIdx + 1} / {explainer.segments.length} · {activeSeg.phaseLabel}
              </span>
              {activeSeg.badge && <span className="explainer-focus-pill">{activeSeg.badge}</span>}
            </div>

            <svg
              id="explainer-svg"
              viewBox="0 0 720 410"
              role="img"
              aria-label={`${explainer.title} 动态路线拆解，当前阶段：${activeSeg.phaseLabel}`}
            >
              <defs>
                <g id={boardSymId}>
                  <ellipse cx="4" cy="5" rx="25" ry="10" fill="#1d4778" opacity="0.24" />
                  <rect x="-24" y="-7" width="50" height="14" rx="7" fill="#102b43" stroke="#fff" strokeWidth="2" />
                  <path d="M16-6h3a6 6 0 0 1 0 12h-3Z" fill="#fc672b" />
                  <ellipse cy="-2" rx="10" ry="8" fill="#fc672b" />
                  <circle cx="1" cy="-3" r="6.2" fill="#fff" />
                  <circle cx="2" cy="-3" r="4.9" fill="#102b43" />
                </g>
                <mask id={maskId}>
                  <path
                    ref={maskARef}
                    d={diagram.tracks[0].path}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="16"
                    strokeLinecap="round"
                  />
                </mask>
              </defs>

              <line x1="360" y1="42" x2="360" y2="386" stroke="#8fb1d1" strokeWidth="1.2" strokeDasharray="4 6" opacity="0.55" />

              <g strokeLinecap="round" fill="none" opacity="0.25">
                <path ref={pathARef} d={diagram.tracks[0].path} stroke="#466076" strokeWidth="5" strokeDasharray="9 10" />
                <path ref={pathBRef} d={diagram.tracks[1].path} stroke="#1754df" strokeWidth="7" />
              </g>

              <g strokeLinecap="round" fill="none">
                <path
                  d={diagram.tracks[0].path}
                  stroke="#526e84"
                  strokeWidth="5.5"
                  strokeDasharray="9 10"
                  mask={`url(#${maskId})`}
                />
                <path ref={drawBRef} d={diagram.tracks[1].path} stroke="#1754df" strokeWidth="7.5" />
              </g>

              <circle ref={pulseBRef} cx="504" cy="67" r="34" fill="#1754df" opacity="0.14" />

              <g ref={boardARef}>
                <use href={`#${boardSymId}`} />
              </g>
              <g ref={boardBRef}>
                <use href={`#${boardSymId}`} />
              </g>

              <g fontSize="14" fontWeight="700" fontFamily="sans-serif">
                <rect x="82" y="18" width="196" height="28" rx="14" fill="#ffffff" fillOpacity="0.88" />
                <line x1="98" y1="32" x2="120" y2="32" stroke="#526e84" strokeWidth="3.2" strokeDasharray="5 4" />
                <text x="128" y="37" fill="#102b43">{diagram.tracks[0].label}</text>

                <rect x="430" y="18" width="206" height="28" rx="14" fill="#ffffff" fillOpacity="0.88" />
                <line x1="446" y1="32" x2="468" y2="32" stroke="#1754df" strokeWidth="3.8" />
                <text x="476" y="37" fill="#1141b3">{diagram.tracks[1].label}</text>
              </g>
            </svg>
          </div>

          <ExplainerHud
            activeSeg={activeSeg}
            edgeTilt={edgeTilt}
            frontWeight={frontWeight}
            backWeight={backWeight}
            isAcrossSlope={isAcrossSlope}
            dirLabelRef={dirLabelRef}
            noseArrowRef={noseArrowRef}
            compareArrowRef={compareArrowRef}
          />
        </div>

        <div className="explainer-caption-bar" aria-live="polite" id="explainer-caption">
          <p>{activeSeg.caption}</p>
        </div>
      </div>

      <div className="explainer-controls">
        <div className="explainer-scrub-row">
          <button
            type="button"
            id="explainer-play-btn"
            className="round-btn"
            aria-label={playing ? '暂停拆解演示' : '播放拆解演示'}
            aria-pressed={playing}
            onClick={() => (playing ? pausePlayback() : startPlayback())}
          >
            <Icon name={playing ? 'pause' : 'play'} />
          </button>

          <div className="explainer-range-wrap">
            <label htmlFor="explainer-scrubber" className="sr-only">
              拖动演示进度
            </label>
            <input
              id="explainer-scrubber"
              type="range"
              className="explainer-range"
              min={0}
              max={explainer.durationSec}
              step={0.05}
              value={currentTime}
              style={{
                background: `linear-gradient(to right, var(--blue) ${progressPct}%, var(--line) ${progressPct}%)`,
              }}
              onChange={(e) => jumpTo(Number(e.target.value), false, true)}
            />
            <div className="explainer-ticks" aria-hidden="true">
              {explainer.segments.map((seg) => (
                <span
                  key={seg.id}
                  style={{ left: `${(seg.startSec / explainer.durationSec) * 100}%` }}
                />
              ))}
            </div>
          </div>

          <span className="mono explainer-clock" id="explainer-clock">
            {formatClock(currentTime)} / {explainer.durationLabel}
          </span>
        </div>

        <div className="explainer-tools">
          <button
            type="button"
            id="explainer-replay-btn"
            className="tool-btn"
            onClick={() => startPlayback(0)}
          >
            重播
          </button>
          <button
            type="button"
            id="explainer-slow-btn"
            className={`tool-btn${slow ? ' is-on' : ''}`}
            aria-pressed={slow}
            onClick={() => {
              const next = !slow
              slowRef.current = next
              setSlow(next)
              syncPlaybackRate(next)
            }}
          >
            0.75 倍速
          </button>
          <button
            type="button"
            id="explainer-loop-btn"
            className={`tool-btn${looping ? ' is-on' : ''}`}
            aria-pressed={looping}
            onClick={() => {
              const next = !looping
              setLooping(next)
              if (next && !playing) startPlayback()
            }}
          >
            循环
          </button>
          {ttsAvailable && (
            <button
              type="button"
              id="explainer-tts-btn"
              className={`tool-btn row gap-xs${ttsEnabled ? ' is-on' : ''}`}
              aria-pressed={ttsEnabled}
              onClick={() => toggleTts(activeSeg)}
            >
              <Icon name={ttsEnabled ? 'volume' : 'volumeOff'} className="ico" />
              <span>{ttsEnabled ? '语音已开' : '语音朗读'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="dialog-topic">分秒字幕</div>
      <div className="explainer-chapters" id="explainer-chapters">
        {explainer.segments.map((seg, idx) => {
          const isCurrent = idx === activeIdx
          return (
            <button
              key={seg.id}
              type="button"
              id={`explainer-chapter-${idx}`}
              className={`chapter-btn${isCurrent ? ' is-active' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
              onClick={() => jumpTo(seg.startSec, true, true)}
            >
              <span className="mono chapter-time">{formatClock(seg.startSec)}</span>
              <span className="chapter-text">
                <strong>{seg.phaseLabel}</strong>
                <span>{seg.caption}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="dialog-topic">要点</div>
      <p>{explainer.summary}</p>

      {explainer.cueDistinctionNote && (
        <div className="callout-warn">{explainer.cueDistinctionNote}</div>
      )}

      <div className="explainer-footer-meta">
        <span>{explainer.disclaimer}</span>
        <span>
          {explainer.sourceCredit}
          {explainer.voiceCredit ? ` ${explainer.voiceCredit}` : ''}
        </span>
      </div>
    </>
  )
}

export function ExplainerModal({
  open,
  lessonId,
  diagram,
  explainer,
  onClose,
}: ExplainerModalProps) {
  return (
    <AppDialog
      open={open && Boolean(explainer && diagram)}
      title={explainer?.title ?? ''}
      onClose={() => {
        cancelWebSpeech()
        onClose()
      }}
      wide
      id="explainer-modal"
    >
      {open && diagram && explainer && (
        <ExplainerBody key={lessonId} lessonId={lessonId} diagram={diagram} explainer={explainer} />
      )}
    </AppDialog>
  )
}
