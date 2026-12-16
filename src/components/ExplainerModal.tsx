import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { DiagramSpec, ExplainerSegment, ExplainerSpec } from '../types/domain.ts'
import { AppDialog } from './AppDialog.tsx'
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

function describeNoseDirection(deg: number): string {
  const distFromDown = Math.abs(90 - deg)
  if (distFromDown <= 18) return '朝向坡下'
  if (distFromDown <= 42) return '偏向坡下'
  return '转向坡侧'
}

function samplePose(path: SVGPathElement, tRaw: number, yawOffset = 0): { x: number; y: number; transform: string } {
  const len = path.getTotalLength()
  if (len <= 0) return { x: 0, y: 0, transform: 'translate(0 0)' }
  const t = Math.min(0.995, Math.max(0.005, tRaw))
  const d = t * len
  const p = path.getPointAtLength(d)
  const before = path.getPointAtLength(Math.max(0, d - 1.5))
  const after = path.getPointAtLength(Math.min(len, d + 1.5))
  const angle = (Math.atan2(after.y - before.y, after.x - before.x) * 180) / Math.PI + yawOffset
  return {
    x: p.x,
    y: p.y,
    transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${angle.toFixed(1)})`,
  }
}

function cancelSpeech(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  } catch {
    // ignore speech errors
  }
}

function speakCaption(text: string, slow: boolean): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'zh-CN'
    utter.rate = slow ? 0.78 : 1.04
    const voices = window.speechSynthesis.getVoices()
    const zh = voices.find((v) => v.lang.toLowerCase().startsWith('zh'))
    if (zh) utter.voice = zh
    window.speechSynthesis.speak(utter)
  } catch {
    // ignore speech errors
  }
}

export function ExplainerModal({
  open,
  lessonId,
  diagram,
  explainer,
  onClose,
}: ExplainerModalProps) {
  const uid = useId().replace(/:/g, '')
  const pathARef = useRef<SVGPathElement | null>(null)
  const pathBRef = useRef<SVGPathElement | null>(null)
  const drawARef = useRef<SVGPathElement | null>(null)
  const drawBRef = useRef<SVGPathElement | null>(null)
  const boardARef = useRef<SVGGElement | null>(null)
  const boardBRef = useRef<SVGGElement | null>(null)
  const pulseBRef = useRef<SVGCircleElement | null>(null)
  const rafRef = useRef<number>(0)
  const lastFrameRef = useRef<number>(0)
  const timeRef = useRef<number>(0)
  const lastSpokenSegRef = useRef<string | null>(null)
  const lengthsRef = useRef<[number, number]>([0, 0])

  const [currentTime, setCurrentTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [slow, setSlow] = useState(false)
  const [looping, setLooping] = useState(false)
  const [ttsOn, setTtsOn] = useState(false)

  const slowRef = useRef(false)
  const loopRef = useRef(false)
  const ttsRef = useRef(false)
  const playingRef = useRef(false)

  useEffect(() => {
    slowRef.current = slow
  }, [slow])
  useEffect(() => {
    loopRef.current = looping
  }, [looping])
  useEffect(() => {
    ttsRef.current = ttsOn
    if (!ttsOn) cancelSpeech()
  }, [ttsOn])
  useEffect(() => {
    playingRef.current = playing
  }, [playing])

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])

  const speechSupported = useMemo(() => {
    try {
      return typeof window !== 'undefined' && 'speechSynthesis' in window
    } catch {
      return false
    }
  }, [])

  const computeTrackT = useCallback(
    (time: number, spec: ExplainerSpec): number => {
      const idx = findSegmentIndex(spec.segments, time)
      const seg = spec.segments[idx]
      if (!seg) return 0
      if (reducedMotion) return (seg.tStart + seg.tEnd) / 2
      const span = Math.max(0.001, seg.endSec - seg.startSec)
      const local = (time - seg.startSec) / span
      return lerp(seg.tStart, seg.tEnd, easeInOut(local))
    },
    [reducedMotion],
  )

  const paintAtTime = useCallback(
    (time: number) => {
      if (!diagram || !explainer) return
      const pA = pathARef.current
      const pB = pathBRef.current
      if (!pA || !pB) return
      const t = computeTrackT(time, explainer)
      const poseA = samplePose(pA, t, diagram.tracks[0].boardYawOffset ?? 0)
      const poseB = samplePose(pB, t, diagram.tracks[1].boardYawOffset ?? 0)
      boardARef.current?.setAttribute('transform', poseA.transform)
      boardBRef.current?.setAttribute('transform', poseB.transform)
      if (pulseBRef.current) {
        pulseBRef.current.setAttribute('cx', poseB.x.toFixed(1))
        pulseBRef.current.setAttribute('cy', poseB.y.toFixed(1))
      }
      const [lenA, lenB] = lengthsRef.current
      if (drawARef.current && lenA > 0) {
        drawARef.current.style.strokeDashoffset = `${Math.max(0, lenA * (1 - t)).toFixed(1)}`
      }
      if (drawBRef.current && lenB > 0) {
        drawBRef.current.style.strokeDashoffset = `${Math.max(0, lenB * (1 - t)).toFixed(1)}`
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

  const startPlayback = useCallback(
    (fromTime?: number) => {
      if (!explainer) return
      stopLoop()
      if (typeof fromTime === 'number') {
        timeRef.current = Math.min(explainer.durationSec, Math.max(0, fromTime))
        lastSpokenSegRef.current = null
        setCurrentTime(timeRef.current)
        paintAtTime(timeRef.current)
      } else if (timeRef.current >= explainer.durationSec - 0.05) {
        timeRef.current = 0
        lastSpokenSegRef.current = null
        setCurrentTime(0)
        paintAtTime(0)
      }

      setPlaying(true)
      playingRef.current = true
      lastFrameRef.current = performance.now()

      const tick = (now: number) => {
        if (!playingRef.current) return
        const dt = Math.min(0.1, Math.max(0, (now - lastFrameRef.current) / 1000))
        lastFrameRef.current = now
        const rate = slowRef.current ? 0.75 : 1
        let next = timeRef.current + dt * rate

        if (next >= explainer.durationSec) {
          if (loopRef.current) {
            next = 0
            lastSpokenSegRef.current = null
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

        timeRef.current = next
        paintAtTime(next)
        setCurrentTime(next)

        if (ttsRef.current) {
          const segIdx = findSegmentIndex(explainer.segments, next)
          const seg = explainer.segments[segIdx]
          if (seg && lastSpokenSegRef.current !== seg.id) {
            lastSpokenSegRef.current = seg.id
            speakCaption(seg.caption, slowRef.current)
          }
        }

        rafRef.current = requestAnimationFrame(tick)
      }

      if (ttsRef.current) {
        const seg = explainer.segments[findSegmentIndex(explainer.segments, timeRef.current)]
        if (seg) {
          lastSpokenSegRef.current = seg.id
          speakCaption(seg.caption, slowRef.current)
        }
      }

      rafRef.current = requestAnimationFrame(tick)
    },
    [explainer, paintAtTime, stopLoop],
  )

  const pausePlayback = useCallback(() => {
    stopLoop()
    playingRef.current = false
    setPlaying(false)
    cancelSpeech()
  }, [stopLoop])

  // Initialize SVG lengths and auto-play on open (unless reduced motion)
  useLayoutEffect(() => {
    if (!open || !diagram || !explainer) return
    const pA = pathARef.current
    const pB = pathBRef.current
    if (pA && pB) {
      const lenA = pA.getTotalLength()
      const lenB = pB.getTotalLength()
      lengthsRef.current = [lenA, lenB]
      if (drawARef.current) {
        drawARef.current.style.strokeDasharray = `${lenA}`
        drawARef.current.style.strokeDashoffset = `${lenA}`
      }
      if (drawBRef.current) {
        drawBRef.current.style.strokeDasharray = `${lenB}`
        drawBRef.current.style.strokeDashoffset = `${lenB}`
      }
    }
    timeRef.current = 0
    lastSpokenSegRef.current = null
    setCurrentTime(0)
    paintAtTime(0)
  }, [open, lessonId, diagram, explainer, paintAtTime])

  useEffect(() => {
    if (!open || !explainer) {
      pausePlayback()
      return
    }
    if (!reducedMotion) {
      const id = window.setTimeout(() => startPlayback(0), 60)
      return () => {
        window.clearTimeout(id)
        pausePlayback()
      }
    }
    return () => pausePlayback()
  }, [open, lessonId, explainer, reducedMotion, startPlayback, pausePlayback])

  const jumpTo = useCallback(
    (sec: number, autoplayAfter = false) => {
      if (!explainer) return
      const clamped = Math.min(explainer.durationSec, Math.max(0, sec))
      cancelSpeech()
      lastSpokenSegRef.current = null
      timeRef.current = clamped
      setCurrentTime(clamped)
      paintAtTime(clamped)
      if (autoplayAfter || playingRef.current) {
        startPlayback(clamped)
      }
    },
    [explainer, paintAtTime, startPlayback],
  )

  // Keyboard shortcuts while open (Left/Right step segments, Space toggles play on non-button elements)
  useEffect(() => {
    if (!open || !explainer) return
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (e.key === 'ArrowRight' && tag !== 'INPUT') {
        e.preventDefault()
        const idx = findSegmentIndex(explainer.segments, timeRef.current)
        const nextIdx = Math.min(explainer.segments.length - 1, idx + 1)
        jumpTo(explainer.segments[nextIdx].startSec)
      } else if (e.key === 'ArrowLeft' && tag !== 'INPUT') {
        e.preventDefault()
        const idx = findSegmentIndex(explainer.segments, timeRef.current)
        const prevIdx = Math.max(0, idx - 1)
        jumpTo(explainer.segments[prevIdx].startSec)
      } else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'INPUT') {
        e.preventDefault()
        if (playingRef.current) pausePlayback()
        else startPlayback()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, explainer, jumpTo, pausePlayback, startPlayback])

  const handleClose = () => {
    pausePlayback()
    onClose()
  }

  if (!explainer || !diagram) return null

  const activeIdx = findSegmentIndex(explainer.segments, currentTime)
  const activeSeg = explainer.segments[activeIdx]
  const prevSeg = explainer.segments[Math.max(0, activeIdx - 1)]
  const segSpan = Math.max(0.001, activeSeg.endSec - activeSeg.startSec)
  const segFrac = reducedMotion
    ? 1
    : easeInOut(Math.min(1, Math.max(0, (currentTime - activeSeg.startSec) / (segSpan * 0.45))))

  const edgeTilt = lerp(prevSeg.edgeTilt, activeSeg.edgeTilt, segFrac)
  const frontWeight = Math.round(lerp(prevSeg.frontWeight, activeSeg.frontWeight, segFrac))
  const backWeight = 100 - frontWeight
  const noseDeg = lerp(prevSeg.noseDeg, activeSeg.noseDeg, segFrac)
  const compareNoseDeg =
    activeSeg.compareNoseDeg !== undefined
      ? lerp(prevSeg.compareNoseDeg ?? activeSeg.compareNoseDeg, activeSeg.compareNoseDeg, segFrac)
      : undefined
  const progressPct = Math.min(100, Math.max(0, (currentTime / explainer.durationSec) * 100))

  const boardSymId = `exp-board-${uid}`
  const snowGradId = `exp-snow-${uid}`

  return (
    <AppDialog
      open={open}
      title={explainer.title}
      onClose={handleClose}
      wide
      id="explainer-modal"
    >
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="badge badge-ok">点开即播 · 100% 离线</span>
        <span className="badge badge-neutral mono">{explainer.durationLabel}</span>
        <small>{explainer.disclaimer}</small>
      </div>

      {/* 16:9 widescreen animated stage */}
      <div className="explainer-stage" id="explainer-stage">
        <div className="explainer-stage-grid">
          {/* Left: synchronized dual-track snow slope */}
          <div className="explainer-canvas">
            <div className="explainer-canvas-top">
              <span className="explainer-phase-pill" id="explainer-active-phase">
                {activeIdx + 1} / {explainer.segments.length} · {activeSeg.phaseLabel}
              </span>
              {activeSeg.badge && (
                <span className="explainer-focus-pill">{activeSeg.badge}</span>
              )}
            </div>

            <svg
              id="explainer-svg"
              viewBox="0 0 720 410"
              role="img"
              aria-label={`${explainer.title} 动态路线拆解，当前阶段：${activeSeg.phaseLabel}`}
            >
              <defs>
                <linearGradient id={snowGradId} x1="0" y1="0" x2="0.9" y2="0.9">
                  <stop stopColor="#d8ebf9" />
                  <stop offset="0.45" stopColor="#f7fcff" />
                  <stop offset="1" stopColor="#dbeaf9" />
                </linearGradient>
                <g id={boardSymId}>
                  <ellipse cx="4" cy="5" rx="25" ry="10" fill="#1d4778" opacity="0.24" />
                  <rect x="-24" y="-7" width="50" height="14" rx="7" fill="#102b43" stroke="#fff" strokeWidth="2" />
                  <path d="M16-6h3a6 6 0 0 1 0 12h-3Z" fill="#fc672b" />
                  <ellipse cy="-2" rx="10" ry="8" fill="#fc672b" />
                  <circle cx="1" cy="-3" r="6.2" fill="#fff" />
                  <circle cx="2" cy="-3" r="4.9" fill="#102b43" />
                </g>
              </defs>
              <rect width="720" height="410" fill={`url(#${snowGradId})`} opacity="0" />
              <line x1="360" y1="42" x2="360" y2="386" stroke="#8fb1d1" strokeWidth="1.2" strokeDasharray="4 6" opacity="0.55" />

              {/* Faint ghost tracks */}
              <g strokeLinecap="round" fill="none" opacity="0.26">
                <path ref={pathARef} d={diagram.tracks[0].path} stroke="#466076" strokeWidth="5" strokeDasharray="9 10" />
                <path ref={pathBRef} d={diagram.tracks[1].path} stroke="#1754df" strokeWidth="7" />
              </g>

              {/* Progressively drawn active trails */}
              <g strokeLinecap="round" fill="none">
                <path ref={drawARef} d={diagram.tracks[0].path} stroke="#526e84" strokeWidth="5.5" />
                <path ref={drawBRef} d={diagram.tracks[1].path} stroke="#1754df" strokeWidth="7.5" />
              </g>

              {/* Highlight halo around reference rider */}
              <circle
                ref={pulseBRef}
                cx="504"
                cy="67"
                r="34"
                fill="#1754df"
                opacity="0.14"
              />

              <g ref={boardARef}>
                <use href={`#${boardSymId}`} />
              </g>
              <g ref={boardBRef}>
                <use href={`#${boardSymId}`} />
              </g>

              {/* Compact inline legend inside SVG */}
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

          {/* Right: live board edge / weight / nose direction HUD */}
          <div className="explainer-hud" aria-label="实时姿态示意">
            <div className="hud-card">
              <div className="hud-label">板刃状态（参考线）</div>
              <svg viewBox="0 0 180 68" className="hud-svg" aria-hidden="true">
                <line x1="14" y1="54" x2="166" y2="54" stroke="#5b7a96" strokeWidth="2" strokeDasharray="4 4" />
                <g transform={`translate(90 42) rotate(${(-edgeTilt).toFixed(1)})`}>
                  <rect x="-48" y="-6" width="96" height="12" rx="6" fill="#e6f1fb" stroke="#1754df" strokeWidth="2.5" />
                  <circle cx="-40" cy="0" r="4" fill={activeSeg.edge === 'heel' ? '#fc672b' : '#7b99b5'} />
                  <circle cx="40" cy="0" r="4" fill={activeSeg.edge === 'toe' ? '#fc672b' : '#7b99b5'} />
                </g>
              </svg>
              <div className="hud-edge-pills">
                <span className={activeSeg.edge === 'heel' ? 'is-on' : undefined}>后刃</span>
                <span className={activeSeg.edge === 'flat' ? 'is-on is-flat' : undefined}>平板</span>
                <span className={activeSeg.edge === 'toe' ? 'is-on' : undefined}>前刃</span>
              </div>
              <div className="hud-note">{activeSeg.edgeNote}</div>
            </div>

            <div className="hud-card">
              <div className="hud-label">
                <span>重心分配示意</span>
                <span className="mono">{frontWeight}% / {backWeight}%</span>
              </div>
              <div className="hud-balance-track" aria-hidden="true">
                <div className="hud-balance-fill" style={{ width: `${frontWeight}%` }} />
                <div className="hud-balance-mid" />
              </div>
              <div className="hud-balance-ends">
                <span>前 / 左脚</span>
                <span>后 / 右脚</span>
              </div>
            </div>

            <div className="hud-card">
              <div className="hud-label">
                <span>板头朝向</span>
                <span className="hud-dir-tag">{describeNoseDirection(noseDeg)}</span>
              </div>
              <svg viewBox="0 0 180 58" className="hud-svg" aria-hidden="true">
                <path d="M26 10 A64 42 0 0 0 154 10" fill="none" stroke="#3c5a75" strokeWidth="1.5" />
                <line x1="90" y1="10" x2="90" y2="52" stroke="#5b7a96" strokeWidth="1.2" strokeDasharray="3 3" />
                {compareNoseDeg !== undefined && (
                  <g transform={`translate(90 10) rotate(${(compareNoseDeg - 90).toFixed(1)})`}>
                    <line x1="0" y1="0" x2="0" y2="38" stroke="#9bb3c8" strokeWidth="3" strokeDasharray="4 3" strokeLinecap="round" />
                  </g>
                )}
                <g transform={`translate(90 10) rotate(${(noseDeg - 90).toFixed(1)})`}>
                  <line x1="0" y1="0" x2="0" y2="40" stroke="#4f8cff" strokeWidth="4" strokeLinecap="round" />
                  <polygon points="0,46 -5,36 5,36" fill="#4f8cff" />
                </g>
                <circle cx="90" cy="10" r="3.5" fill="#ffffff" />
                <text x="16" y="14" fill="#9bb3c8" fontSize="9">坡侧</text>
                <text x="144" y="14" fill="#9bb3c8" fontSize="9">坡侧</text>
                <text x="90" y="57" fill="#9bb3c8" fontSize="8" textAnchor="middle">坡下 ↓</text>
              </svg>
            </div>
          </div>
        </div>

        {/* Synchronized cinema subtitle overlay */}
        <div className="explainer-caption-bar" aria-live="polite" id="explainer-caption">
          <p>{activeSeg.caption}</p>
        </div>
      </div>

      {/* Scrubbable timeline & controls */}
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
              onChange={(e) => jumpTo(Number(e.target.value), false)}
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

        <div className="video-tools">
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
            onClick={() => setSlow((s) => !s)}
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
          {speechSupported && (
            <button
              type="button"
              id="explainer-tts-btn"
              className={`tool-btn row${ttsOn ? ' is-on' : ''}`}
              style={{ gap: 6 }}
              aria-pressed={ttsOn}
              onClick={() => {
                const next = !ttsOn
                setTtsOn(next)
                if (next) {
                  lastSpokenSegRef.current = activeSeg.id
                  speakCaption(activeSeg.caption, slow)
                } else {
                  cancelSpeech()
                }
              }}
            >
              <Icon name={ttsOn ? 'volume' : 'volumeOff'} className="ico" />
              <span>{ttsOn ? '语音已开' : '语音朗读'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Clickable chapter transcript */}
      <div className="dialog-topic">分秒字幕（点击任意段跳转）</div>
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
              onClick={() => jumpTo(seg.startSec, true)}
            >
              <span className="mono chapter-time">
                {formatClock(seg.startSec)}
              </span>
              <span className="chapter-text">
                <strong>{seg.phaseLabel}</strong>
                <span>{seg.caption}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="dialog-topic">要点摘要</div>
      <p>{explainer.summary}</p>

      {explainer.cueDistinctionNote && (
        <div className="callout-warn">{explainer.cueDistinctionNote}</div>
      )}

      <p style={{ fontSize: 12, color: 'var(--quiet)' }}>{explainer.sourceCredit}</p>
    </AppDialog>
  )
}
