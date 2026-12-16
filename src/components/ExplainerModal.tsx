import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { readCachedAudioBlobUrl } from '../engine/offline.ts'
import {
  describeNoseDirection,
  normalizeDownhillDeg,
  sampleTrackPose,
} from '../engine/trackGeometry.ts'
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

function cancelWebSpeech(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  } catch {
    // ignore speech errors
  }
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

  const rafRef = useRef<number>(0)
  const lastFrameRef = useRef<number>(0)
  const timeRef = useRef<number>(0)
  const lastSpokenSegRef = useRef<string | null>(null)
  const speechActiveRef = useRef<boolean>(false)
  const speechGuardTimerRef = useRef<number>(0)
  const speechTokenRef = useRef<number>(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioSegIdRef = useRef<string | null>(null)
  const blobUrlsRef = useRef<Map<string, string>>(new Map())
  const snapSegIdxRef = useRef<number | null>(null)
  const lengthsRef = useRef<[number, number]>([0, 0])

  const [currentTime, setCurrentTime] = useState(0)
  const [snapSegment, setSnapSegment] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [slow, setSlow] = useState(false)
  const [looping, setLooping] = useState(false)
  const [ttsOn, setTtsOn] = useState(false)
  const [waitingSpeech, setWaitingSpeech] = useState(false)
  const [audioNotice, setAudioNotice] = useState<string | null>(null)
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  const slowRef = useRef(false)
  const loopRef = useRef(false)
  const ttsRef = useRef(false)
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

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Pre-resolve already-cached MP3 clips from CacheStorage (zero network calls) so audio.play()
  // can start synchronously inside the user's click gesture even when completely offline.
  useEffect(() => {
    let cancelled = false
    const map = blobUrlsRef.current
    const urls = [...new Set(explainer.segments.map((s) => s.audioUrl).filter((u): u is string => Boolean(u)))]
    for (const url of urls) {
      void readCachedAudioBlobUrl(url).then((blobUrl) => {
        if (!blobUrl) return
        if (cancelled) {
          URL.revokeObjectURL(blobUrl)
          return
        }
        const prev = map.get(url)
        if (prev) URL.revokeObjectURL(prev)
        map.set(url, blobUrl)
      })
    }
    return () => {
      cancelled = true
      for (const blobUrl of map.values()) {
        URL.revokeObjectURL(blobUrl)
      }
      map.clear()
    }
  }, [explainer])

  const hasAudioClips = useMemo(
    () => typeof Audio !== 'undefined' && explainer.segments.some((s) => Boolean(s.audioUrl)),
    [explainer],
  )

  const speechSupported = useMemo(() => {
    try {
      return typeof window !== 'undefined' && 'speechSynthesis' in window
    } catch {
      return false
    }
  }, [])

  const ttsAvailable = hasAudioClips || speechSupported
  const isAcrossSlope = (diagram.tracks[1].boardOrientation ?? 'tangent') === 'across_slope'

  const getOrCreateAudio = useCallback((): HTMLAudioElement | null => {
    if (typeof Audio === 'undefined') return null
    if (!audioRef.current) {
      const el = new Audio()
      el.preload = 'auto'
      audioRef.current = el
    }
    return audioRef.current
  }, [])

  const clearGuardTimer = useCallback(() => {
    if (speechGuardTimerRef.current) {
      window.clearTimeout(speechGuardTimerRef.current)
      speechGuardTimerRef.current = 0
    }
  }, [])

  const clearSpeechState = useCallback(() => {
    speechTokenRef.current += 1
    clearGuardTimer()
    speechActiveRef.current = false
    audioSegIdRef.current = null
    setWaitingSpeech(false)
    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.onerror = null
      audio.pause()
      try {
        audio.currentTime = 0
      } catch {
        // ignore if metadata not loaded
      }
    }
    cancelWebSpeech()
  }, [clearGuardTimer])

  const pauseSpeechInPlace = useCallback(() => {
    clearGuardTimer()
    speechActiveRef.current = false
    setWaitingSpeech(false)
    const audio = audioRef.current
    if (audio && audioSegIdRef.current && !audio.paused) {
      audio.pause()
    }
    cancelWebSpeech()
  }, [clearGuardTimer])

  const speakWithWebSpeech = useCallback(
    (seg: ExplainerSegment, token: number) => {
      if (!speechSupported) {
        if (speechTokenRef.current === token) {
          clearGuardTimer()
          speechActiveRef.current = false
          setWaitingSpeech(false)
        }
        return
      }
      try {
        cancelWebSpeech()
        const utter = new SpeechSynthesisUtterance(seg.caption)
        utter.lang = 'zh-CN'
        utter.rate = slowRef.current ? 0.78 : 1.04
        const voices = window.speechSynthesis.getVoices()
        const zh = voices.find((v) => v.lang.toLowerCase().startsWith('zh'))
        if (zh) utter.voice = zh

        const finish = () => {
          if (speechTokenRef.current !== token) return
          clearGuardTimer()
          speechActiveRef.current = false
          setWaitingSpeech(false)
        }
        utter.onend = finish
        utter.onerror = finish
        speechActiveRef.current = true
        clearGuardTimer()
        speechGuardTimerRef.current = window.setTimeout(finish, 18000)
        window.speechSynthesis.speak(utter)
      } catch {
        if (speechTokenRef.current === token) {
          clearGuardTimer()
          speechActiveRef.current = false
          setWaitingSpeech(false)
        }
      }
    },
    [speechSupported, clearGuardTimer],
  )

  const speakSegment = useCallback(
    (seg: ExplainerSegment) => {
      if (!ttsAvailable) return
      clearSpeechState()
      const token = speechTokenRef.current
      const rate = slowRef.current ? 0.75 : 1

      if (hasAudioClips && seg.audioUrl) {
        const audio = getOrCreateAudio()
        if (audio) {
          const audioUrl = seg.audioUrl
          const cachedBlob = blobUrlsRef.current.get(audioUrl)
          const src = cachedBlob ?? audioUrl
          let retriedCache = Boolean(cachedBlob)

          const finish = () => {
            if (speechTokenRef.current !== token) return
            clearGuardTimer()
            speechActiveRef.current = false
            setWaitingSpeech(false)
          }

          const handleFailure = (err?: unknown) => {
            if (speechTokenRef.current !== token) return
            const errName = err instanceof DOMException ? err.name : ''
            if (errName === 'NotAllowedError') {
              setAudioNotice('请再次点击「语音朗读」开始播放')
              finish()
              return
            }
            if (!retriedCache) {
              retriedCache = true
              void readCachedAudioBlobUrl(audioUrl).then((lateBlob) => {
                if (speechTokenRef.current !== token) {
                  if (lateBlob) URL.revokeObjectURL(lateBlob)
                  return
                }
                if (lateBlob) {
                  blobUrlsRef.current.set(audioUrl, lateBlob)
                  audio.src = lateBlob
                  audio.playbackRate = slowRef.current ? 0.75 : 1
                  void audio.play().catch((playErr) => handleFailure(playErr))
                  return
                }
                audioSegIdRef.current = null
                if (speechSupported) {
                  setAudioNotice('本课语音暂未缓存，已切回系统朗读')
                  speakWithWebSpeech(seg, token)
                } else {
                  setAudioNotice('当前离线且未保存本课语音')
                  finish()
                }
              })
              return
            }
            audioSegIdRef.current = null
            if (speechSupported) {
              setAudioNotice('语音加载失败，已切回系统朗读')
              speakWithWebSpeech(seg, token)
            } else {
              setAudioNotice('当前无法播放本课语音')
              finish()
            }
          }

          setAudioNotice(null)
          audioSegIdRef.current = seg.id
          speechActiveRef.current = true
          audio.onended = finish
          audio.onerror = () => handleFailure()
          audio.src = src
          audio.playbackRate = rate
          const guardMs = Math.max(22000, Math.ceil(((seg.audioDurationSec ?? 10) / 0.75) * 1000) + 10000)
          clearGuardTimer()
          speechGuardTimerRef.current = window.setTimeout(finish, guardMs)
          const playPromise = audio.play()
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch((err) => handleFailure(err))
          }
          return
        }
      }

      speakWithWebSpeech(seg, token)
    },
    [ttsAvailable, clearSpeechState, hasAudioClips, getOrCreateAudio, clearGuardTimer, speechSupported, speakWithWebSpeech],
  )

  const resumeOrSpeakSegment = useCallback(
    (seg: ExplainerSegment) => {
      const audio = audioRef.current
      if (hasAudioClips && seg.audioUrl && audio && audioSegIdRef.current === seg.id && !audio.ended) {
        if (!audio.paused) {
          speechActiveRef.current = true
          return
        }
        if (audio.currentTime > 0) {
          const token = speechTokenRef.current
          audio.playbackRate = slowRef.current ? 0.75 : 1
          speechActiveRef.current = true
          const remaining = Number.isFinite(audio.duration)
            ? Math.max(2, audio.duration - audio.currentTime)
            : (seg.audioDurationSec ?? 10)
          clearGuardTimer()
          speechGuardTimerRef.current = window.setTimeout(() => {
            if (speechTokenRef.current !== token) return
            speechActiveRef.current = false
            setWaitingSpeech(false)
          }, Math.max(18000, Math.ceil((remaining / 0.75) * 1000) + 10000))
          const p = audio.play()
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              if (speechTokenRef.current === token) speakSegment(seg)
            })
          }
          return
        }
      }
      speakSegment(seg)
    },
    [hasAudioClips, clearGuardTimer, speakSegment],
  )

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

      // Sync direction compass directly to real SVG path tangent (or segment override for pendulum stop)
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
    pauseSpeechInPlace()
  }, [stopLoop, pauseSpeechInPlace])

  const startPlayback = useCallback(
    (fromTime?: number, keepSnap = false) => {
      stopLoop()
      if (typeof fromTime === 'number') {
        timeRef.current = Math.min(explainer.durationSec, Math.max(0, fromTime))
        lastSpokenSegRef.current = null
        audioSegIdRef.current = null
        setCurrentTime(timeRef.current)
        paintAtTime(timeRef.current)
      } else if (timeRef.current >= explainer.durationSec - 0.05) {
        timeRef.current = 0
        lastSpokenSegRef.current = null
        audioSegIdRef.current = null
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

        // When pre-synthesized audio is active, pace the segment's motion smoothly across the full clip duration.
        let segScale = 1
        if (ttsRef.current && speechActiveRef.current && curSeg?.audioDurationSec) {
          const span = Math.max(0.001, curSeg.endSec - curSeg.startSec)
          if (curSeg.audioDurationSec > span) {
            segScale = span / curSeg.audioDurationSec
          }
        }
        let next = timeRef.current + dt * rate * segScale

        // While TTS is speaking, hold gently at the end of the current segment so narration is never cut off.
        if (ttsRef.current && speechActiveRef.current && curSeg && next >= curSeg.endSec) {
          next = Math.max(timeRef.current, curSeg.endSec - 0.01)
          setWaitingSpeech(true)
        } else {
          setWaitingSpeech(false)
        }

        if (next >= explainer.durationSec) {
          if (loopRef.current) {
            next = 0
            lastSpokenSegRef.current = null
            audioSegIdRef.current = null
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
          resumeOrSpeakSegment(seg)
        }
      }

      rafRef.current = requestAnimationFrame(tick)
    },
    [explainer, paintAtTime, stopLoop, speakSegment, resumeOrSpeakSegment],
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
      speechTokenRef.current += 1
      clearGuardTimer()
      speechActiveRef.current = false
      audioSegIdRef.current = null
      playingRef.current = false
      const audio = audioRef.current
      if (audio) {
        audio.onended = null
        audio.onerror = null
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      }
      cancelWebSpeech()
    }
    if (!reducedMotion) {
      const id = window.setTimeout(() => startPlayback(0), 60)
      return () => {
        window.clearTimeout(id)
        cleanup()
      }
    }
    return cleanup
  }, [reducedMotion, startPlayback, clearGuardTimer])

  const jumpTo = useCallback(
    (sec: number, autoplayAfter = false, snapToTarget = false) => {
      const clamped = Math.min(explainer.durationSec, Math.max(0, sec))
      clearSpeechState()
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
    [explainer, clearSpeechState, paintAtTime, startPlayback],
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
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="badge badge-ok">点开即播 · 100% 离线</span>
        <span className="badge badge-neutral mono">{explainer.durationLabel}</span>
        {waitingSpeech && <span className="badge badge-info">等待本句朗读完成…</span>}
        {audioNotice && (
          <span className="badge badge-warn" id="explainer-audio-notice">
            {audioNotice}
          </span>
        )}
        <small>{explainer.disclaimer}</small>
      </div>

      <div className="explainer-stage" id="explainer-stage" data-lesson={lessonId}>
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

              {/* Faint ghost tracks */}
              <g strokeLinecap="round" fill="none" opacity="0.25">
                <path ref={pathARef} d={diagram.tracks[0].path} stroke="#466076" strokeWidth="5" strokeDasharray="9 10" />
                <path ref={pathBRef} d={diagram.tracks[1].path} stroke="#1754df" strokeWidth="7" />
              </g>

              {/* Progressively revealed trails: left stays truly dashed via mask, right stays solid */}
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

          <div className="explainer-hud" aria-label="实时姿态示意">
            <div className="hud-card hud-card-edge">
              <div className="hud-label">
                <span>板刃状态</span>
                <span className="hud-sub">{isAcrossSlope ? '单刃示意' : '左脚在前示意'}</span>
              </div>
              <svg viewBox="0 0 180 76" className="hud-svg" aria-hidden="true">
                <line x1="14" y1="52" x2="166" y2="52" stroke="#5b7a96" strokeWidth="2" strokeDasharray="4 4" />
                <g transform={`translate(90 38) rotate(${(-edgeTilt).toFixed(1)})`}>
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

            <div className="hud-card hud-card-dir">
              <div className="hud-label">
                <span>{isAcrossSlope ? '滑行方向' : '板头朝向'}</span>
                <span className="hud-dir-tag" ref={dirLabelRef} />
              </div>
              <svg viewBox="0 0 180 60" className="hud-svg" aria-hidden="true">
                <path d="M26 10 A64 42 0 0 0 154 10" fill="none" stroke="#3c5a75" strokeWidth="1.5" />
                <line x1="90" y1="10" x2="90" y2="50" stroke="#5b7a96" strokeWidth="1.2" strokeDasharray="3 3" />
                <g ref={compareArrowRef} transform="translate(90 10) rotate(0)">
                  <line x1="0" y1="0" x2="0" y2="36" stroke="#9bb3c8" strokeWidth="3" strokeDasharray="4 3" strokeLinecap="round" />
                </g>
                <g ref={noseArrowRef} transform="translate(90 10) rotate(0)">
                  <line x1="0" y1="0" x2="0" y2="38" stroke="#4f8cff" strokeWidth="4" strokeLinecap="round" />
                  <polygon points="0,44 -5,34 5,34" fill="#4f8cff" />
                </g>
                <circle cx="90" cy="10" r="3.5" fill="#ffffff" />
                <text x="14" y="14" fill="#9bb3c8" fontSize="9">坡侧</text>
                <text x="146" y="14" fill="#9bb3c8" fontSize="9">坡侧</text>
                <text x="90" y="58" fill="#9bb3c8" fontSize="8" textAnchor="middle">坡下 ↓</text>
              </svg>
              <div className="hud-note">蓝实线=参考 · 灰虚线=对比</div>
            </div>

            <div className="hud-card hud-card-balance">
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
          </div>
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
              if (audioRef.current) {
                audioRef.current.playbackRate = next ? 0.75 : 1
              }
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
              className={`tool-btn row${ttsOn ? ' is-on' : ''}`}
              style={{ gap: 6 }}
              aria-pressed={ttsOn}
              onClick={() => {
                const next = !ttsOn
                ttsRef.current = next
                setTtsOn(next)
                if (next) {
                  lastSpokenSegRef.current = activeSeg.id
                  speakSegment(activeSeg)
                } else {
                  lastSpokenSegRef.current = null
                  setAudioNotice(null)
                  clearSpeechState()
                }
              }}
            >
              <Icon name={ttsOn ? 'volume' : 'volumeOff'} className="ico" />
              <span>{ttsOn ? '语音已开' : '语音朗读'}</span>
            </button>
          )}
        </div>
      </div>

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

      <div className="dialog-topic">要点摘要</div>
      <p>{explainer.summary}</p>

      {explainer.cueDistinctionNote && (
        <div className="callout-warn">{explainer.cueDistinctionNote}</div>
      )}

      <p style={{ fontSize: 12, color: 'var(--quiet)' }}>
        {explainer.sourceCredit}
        {explainer.voiceCredit ? ` ${explainer.voiceCredit}` : ''}
      </p>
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
