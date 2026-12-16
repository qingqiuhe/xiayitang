import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { DiagramSpec } from '../types/domain.ts'
import { Icon } from './Icons.tsx'

interface SlopeDiagramProps {
  lessonId: string
  diagram: DiagramSpec
  phaseIndex: number
  onPhaseChange: (index: number) => void
  /** Incrementing this counter pauses any active playback (e.g. when opening a modal). */
  pauseSignal: number
}

interface Pose {
  x: number
  y: number
  angle: number
  transform: string
}

function generateTrees(seedInit: number): Array<{ x: number; y: number; scale: number }> {
  let seed = seedInit
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const list: Array<{ x: number; y: number; scale: number }> = []
  for (let i = 0; i < 120; i++) {
    const y = i * 3.55
    const x =
      i % 2 === 1
        ? 722 - rand() * (y < 207 ? 62 : 82 + (y - 210) * 0.22)
        : rand() * (64 + 26 * Math.sin(y * 0.017))
    list.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, scale: Math.round((rand() * 0.68 + 0.56) * 100) / 100 })
  }
  return list
}

function generateContours(): string[] {
  const paths: string[] = []
  for (let i = -1; i < 11; i++) {
    const y = i * 46
    paths.push(`M-40 ${y} q120 26 181 6t221 5t240 -8t208 0`)
  }
  return paths
}

function samplePose(path: SVGPathElement, tRaw: number, yawOffset = 0): Pose {
  const len = path.getTotalLength()
  if (len <= 0) return { x: 0, y: 0, angle: 0, transform: 'translate(0 0)' }
  const t = Math.min(0.995, Math.max(0.005, tRaw))
  const d = t * len
  const p = path.getPointAtLength(d)
  const before = path.getPointAtLength(Math.max(0, d - 1.5))
  const after = path.getPointAtLength(Math.min(len, d + 1.5))
  const angle = (Math.atan2(after.y - before.y, after.x - before.x) * 180) / Math.PI + yawOffset
  return {
    x: p.x,
    y: p.y,
    angle,
    transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${angle.toFixed(1)})`,
  }
}

export function SlopeDiagram({
  lessonId,
  diagram,
  phaseIndex,
  onPhaseChange,
  pauseSignal,
}: SlopeDiagramProps) {
  const uid = useId().replace(/:/g, '')
  const pathARef = useRef<SVGPathElement | null>(null)
  const pathBRef = useRef<SVGPathElement | null>(null)
  const boardARef = useRef<SVGGElement | null>(null)
  const boardBRef = useRef<SVGGElement | null>(null)
  const rafRef = useRef<number>(0)
  const phaseRef = useRef<number>(phaseIndex)
  const [playing, setPlaying] = useState(false)
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })
  const [geometry, setGeometry] = useState<{
    arrows: Array<{ key: string; transform: string; fill: string }>
    markers: Array<{ key: string; x: number; y: number; label: string; isRef: boolean }>
  }>({ arrows: [], markers: [] })

  const trees = useMemo(() => generateTrees(diagram.seed), [diagram.seed])
  const contours = useMemo(() => generateContours(), [])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', listener)
    return () => mq.removeEventListener('change', listener)
  }, [])

  const applyBoardT = useCallback(
    (t: number) => {
      const pA = pathARef.current
      const pB = pathBRef.current
      if (!pA || !pB) return
      const poseA = samplePose(pA, t, diagram.tracks[0].boardYawOffset ?? 0)
      const poseB = samplePose(pB, t, diagram.tracks[1].boardYawOffset ?? 0)
      if (boardARef.current) boardARef.current.setAttribute('transform', poseA.transform)
      if (boardBRef.current) boardBRef.current.setAttribute('transform', poseB.transform)
    },
    [diagram],
  )

  const stopPlayback = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    setPlaying(false)
  }, [])

  useEffect(() => {
    stopPlayback()
  }, [pauseSignal, lessonId, stopPlayback])

  useEffect(() => () => stopPlayback(), [stopPlayback])

  // Compute arrows and markers once paths are mounted in the DOM
  useLayoutEffect(() => {
    const pA = pathARef.current
    const pB = pathBRef.current
    if (!pA || !pB) return
    const paths = [pA, pB]
    const arrows: Array<{ key: string; transform: string; fill: string }> = []
    const markers: Array<{ key: string; x: number; y: number; label: string; isRef: boolean }> = []

    diagram.tracks.forEach((track, idx) => {
      const isRef = track.variant === 'reference'
      const fill = isRef ? '#1754df' : '#658198'
      track.arrowAt.forEach((t, ai) => {
        const pose = samplePose(paths[idx], t, 0)
        arrows.push({ key: `${track.id}-a-${ai}`, transform: pose.transform, fill })
      })
      track.markers?.forEach((m, mi) => {
        const pathEl = paths[idx]
        const len = pathEl.getTotalLength()
        const tClamped = Math.min(0.99, Math.max(0.01, m.t))
        const p = pathEl.getPointAtLength(tClamped * len)
        const pPrev = pathEl.getPointAtLength(Math.max(0, tClamped - 0.04) * len)
        const pNext = pathEl.getPointAtLength(Math.min(1, tClamped + 0.04) * len)
        const midX = (pPrev.x + pNext.x) / 2
        const midY = (pPrev.y + pNext.y) / 2
        let ox = midX - p.x
        let oy = midY - p.y
        const mag = Math.hypot(ox, oy)
        const dist = 34
        if (mag > 0.8) {
          ox = (ox / mag) * dist
          oy = (oy / mag) * dist
        } else {
          // Nearly straight segment: offset toward open center snowfield
          const tx = pNext.x - pPrev.x
          const ty = pNext.y - pPrev.y
          if (Math.abs(ty) >= Math.abs(tx)) {
            ox = p.x < 360 ? dist : -dist
            oy = 0
          } else {
            ox = 0
            oy = -dist
          }
        }
        const mx = Math.min(640, Math.max(80, p.x + ox))
        const my = Math.min(384, Math.max(54, p.y + oy))
        markers.push({ key: `${track.id}-m-${mi}`, x: mx, y: my, label: m.label, isRef })
      })
    })
    setGeometry({ arrows, markers })
    const initial = diagram.phases[phaseRef.current] ?? diagram.phases[diagram.defaultPhase]
    applyBoardT(initial.t)
    phaseRef.current = initial.index
  }, [diagram, applyBoardT])

  // Keep boards positioned at the selected phase when paused
  useEffect(() => {
    if (playing) return
    const p = diagram.phases[phaseIndex] ?? diagram.phases[0]
    phaseRef.current = p.index
    applyBoardT(p.t)
  }, [phaseIndex, playing, diagram, applyBoardT])

  const handleSelectPhase = (idx: number) => {
    stopPlayback()
    phaseRef.current = idx
    onPhaseChange(idx)
    applyBoardT(diagram.phases[idx].t)
  }

  const handleTogglePlay = () => {
    if (playing) {
      stopPlayback()
      return
    }
    const begin = performance.now()
    const duration = diagram.durationMs
    const cycles = diagram.cycles
    setPlaying(true)

    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - begin) / duration))
      const cycleSpan = 1 / cycles
      const u = progress === 1 ? cycleSpan : progress % cycleSpan
      let activeIdx = 2
      if (u < diagram.phases[0].cycleEnd) activeIdx = 0
      else if (u < diagram.phases[1].cycleEnd) activeIdx = 1

      if (reducedMotion) {
        const offset = cycles === 2 && progress >= 0.5 ? 0.5 : 0
        applyBoardT(Math.min(0.98, diagram.phases[activeIdx].t + offset))
      } else {
        applyBoardT(progress)
      }

      if (activeIdx !== phaseRef.current) {
        phaseRef.current = activeIdx
        onPhaseChange(activeIdx)
      }

      if (progress >= 1) {
        stopPlayback()
      } else {
        rafRef.current = requestAnimationFrame(tick)
      }
    }

    rafRef.current = requestAnimationFrame(tick)
  }

  const handlePhaseKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      handleSelectPhase((idx + 1) % 3)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      handleSelectPhase((idx + 2) % 3)
    }
  }

  const activePhase = diagram.phases[phaseIndex] ?? diagram.phases[0]
  const snowGradId = `snowfield-${uid}`
  const groomId = `groom-${uid}`
  const firId = `fir-${uid}`
  const boardId = `board-${uid}`

  return (
    <div className="map-card">
      <div className="terrain">
        <svg
          id={`diagram-svg-${lessonId}`}
          viewBox="0 0 720 410"
          role="img"
          aria-label={diagram.ariaLabel}
        >
          <defs>
            <linearGradient id={snowGradId} x1="0" y1="0" x2="0.9" y2="0.8">
              <stop stopColor="#d8ebf9" />
              <stop offset="0.42" stopColor="#f9fdff" />
              <stop offset="1" stopColor="#dfedfc" />
            </linearGradient>
            <pattern
              id={groomId}
              width="7"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(11)"
            >
              <path d="M1 0v6" stroke="#8fb1d1" strokeOpacity="0.14" strokeWidth="1.2" />
            </pattern>
            <g id={firId}>
              <path d="m-5 3 10-8 24 15-12 1 8 7Z" fill="#79a6d1" opacity="0.38" />
              <path
                d="m0 6-11-3 5-6-2-1 5-7h-2l5-11 5 11H3l5 7H6l5 7Z"
                fill="#2c6481"
              />
              <path d="M0 6V-22l-5 11h2l-5 7h2l-5 7Z" fill="#6b9cb6" />
              <path
                d="m0-22-5 11 5-3 5 3Zm0 8-7 9 7-3 6 3ZM0-7-9 1l9-3 8 3Z"
                fill="#f3faff"
              />
            </g>
            <g id={boardId}>
              <ellipse cx="4" cy="5" rx="26" ry="10" fill="#1d4778" opacity="0.22" />
              <rect
                x="-25"
                y="-7"
                width="52"
                height="14"
                rx="7"
                fill="#102b43"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <path d="M17-6h3a6 6 0 0 1 0 12h-3Z" fill="#fc672b" />
              <path
                d="m-10 0 6-5h7l7 5"
                fill="none"
                stroke="#223c4c"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <path d="M-13-3v7m25-7v7" stroke="#f4fafd" strokeWidth="3" />
              <path
                d="m-15 7 10-8 10-1 10-7"
                stroke="#102b43"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="m-12 5 7-6 10-1 7-5"
                stroke="#fc672b"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
              />
              <ellipse cy="-2" rx="10" ry="8" fill="#fc672b" />
              <circle cx="1" cy="-3" r="6.5" fill="#ffffff" />
              <circle cx="2" cy="-3" r="5.2" fill="#102b43" />
              <path d="M5-6q3 3 0 6" stroke="#9ce3ff" strokeWidth="1.8" fill="none" />
            </g>
          </defs>

          <rect width="720" height="410" fill={`url(#${snowGradId})`} />
          <rect width="720" height="410" fill={`url(#${groomId})`} />

          <g fill="#c8dff3">
            <path d="M0 0h118C62 88 116 117 78 187S24 330 74 410H0Z" />
            <path d="M720 0h-54c-54 88 54 156-2 212s-34 135-88 198h144Z" />
          </g>
          <g fill="#abcce7" opacity="0.78">
            <path d="M0 0h50c58 88-36 204-26 260s34 108 16 150H0Z" />
            <path d="M720 100c-22 83 18 104-28 178s-58 73-68 132h96Z" />
          </g>

          <g stroke="#93b7d6" fill="none" opacity="0.38" strokeWidth="1.1">
            {contours.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>

          <g aria-hidden="true">
            {trees.map((t, i) => (
              <use key={i} href={`#${firId}`} transform={`translate(${t.x} ${t.y}) scale(${t.scale})`} />
            ))}
          </g>

          {/* Subtle center divider line separating comparison vs reference */}
          <line
            x1="360"
            y1="48"
            x2="360"
            y2="378"
            stroke="#9fbdd8"
            strokeWidth="1"
            strokeDasharray="4 6"
            opacity="0.45"
          />

          <g strokeLinecap="round" fill="none">
            <path
              ref={pathARef}
              d={diagram.tracks[0].path}
              stroke="#658198"
              strokeWidth="4.5"
              strokeDasharray="9 10"
            />
            <path
              ref={pathBRef}
              d={diagram.tracks[1].path}
              stroke="#1754df"
              strokeWidth="7"
            />
          </g>

          <g aria-hidden="true">
            {geometry.arrows.map((a) => (
              <path key={a.key} transform={a.transform} fill={a.fill} d="M9 0-7-8-4 0-7 8Z" />
            ))}
          </g>

          <g ref={boardARef} aria-hidden="true">
            <use href={`#${boardId}`} />
          </g>
          <g ref={boardBRef} aria-hidden="true">
            <use href={`#${boardId}`} />
          </g>

          <g aria-hidden="true">
            {geometry.markers.map((m) => (
              <g key={m.key} transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})`}>
                <rect
                  x={m.label.length > 1 ? -19 : -12}
                  y="-11"
                  width={m.label.length > 1 ? 38 : 24}
                  height="22"
                  rx="11"
                  fill={m.isRef ? '#1754df' : '#466076'}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  textAnchor="middle"
                  y="4"
                  fill="#ffffff"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="sans-serif"
                >
                  {m.label}
                </text>
              </g>
            ))}
          </g>
        </svg>

        <span className="track-label is-compare">
          <i aria-hidden="true" />
          <span>{diagram.tracks[0].label}</span>
        </span>
        <span className="track-label is-reference">
          <i aria-hidden="true" />
          <span>{diagram.tracks[1].label}</span>
        </span>
        <div className="slope-down" aria-hidden="true">
          <span>坡下</span>
          <Icon name="down" />
        </div>
        <span className="map-note">{diagram.caption}</span>
      </div>

      <div className="path-controls">
        <button
          type="button"
          id="diagram-play-toggle"
          className="round-btn"
          aria-label={playing ? '暂停路线对比' : '播放路线对比'}
          aria-pressed={playing}
          onClick={handleTogglePlay}
        >
          <Icon name={playing ? 'pause' : 'play'} />
        </button>

        <div className="phases" role="group" aria-label="选择转弯阶段">
          {diagram.phases.map((p, idx) => {
            const active = idx === activePhase.index
            return (
              <button
                key={p.index}
                type="button"
                id={`diagram-phase-${idx}`}
                className={active ? 'is-active' : undefined}
                aria-pressed={active}
                onClick={() => handleSelectPhase(idx)}
                onKeyDown={(e) => handlePhaseKeyDown(e, idx)}
              >
                {p.label}
              </button>
            )
          })}
        </div>
      </div>

      <details className="diagram-alt" id="diagram-text-alt">
        <summary>
          <span>查看路线图文字说明</span>
          {reducedMotion && <span className="badge badge-neutral">已启用减少动态效果</span>}
        </summary>
        <div className="diagram-alt-body">
          <p>
            <strong>虚线（对比）：</strong>
            {diagram.tracks[0].label}；<strong>实线（参考）：</strong>
            {diagram.tracks[1].label}。
          </p>
          <p>
            <strong>当前阶段（{activePhase.label}）：</strong>
            {activePhase.textAlt}
          </p>
          <p>
            <strong>图示说明：</strong>
            {diagram.limitation}
          </p>
        </div>
      </details>
    </div>
  )
}
