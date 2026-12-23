import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { readCachedAudioBlobUrl } from '../engine/offline.ts'
import type { ExplainerSegment, ExplainerSpec } from '../types/domain.ts'

export function cancelWebSpeech(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  } catch {
    // ignore speech errors
  }
}

export function useExplainerAudio(explainer: ExplainerSpec) {
  const speechActiveRef = useRef(false)
  const speechGuardTimerRef = useRef(0)
  const speechTokenRef = useRef(0)
  const lastSpokenSegRef = useRef<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioSegIdRef = useRef<string | null>(null)
  const blobUrlsRef = useRef<Map<string, string>>(new Map())
  const slowRef = useRef(false)
  const ttsRef = useRef(false)

  const [ttsEnabled, setTtsEnabled] = useState(false)
  const [waitingSpeech, setWaitingSpeech] = useState(false)
  const [audioNotice, setAudioNotice] = useState<string | null>(null)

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

  const stopAudio = useCallback(() => {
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

  const pauseAudio = useCallback(() => {
    clearGuardTimer()
    speechActiveRef.current = false
    setWaitingSpeech(false)
    const audio = audioRef.current
    if (audio && audioSegIdRef.current && !audio.paused) {
      audio.pause()
    }
    cancelWebSpeech()
  }, [clearGuardTimer])

  const disposeAudio = useCallback(() => {
    speechTokenRef.current += 1
    clearGuardTimer()
    speechActiveRef.current = false
    audioSegIdRef.current = null
    lastSpokenSegRef.current = null
    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.onerror = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    cancelWebSpeech()
  }, [clearGuardTimer])

  const resetSegmentCursor = useCallback(() => {
    lastSpokenSegRef.current = null
    audioSegIdRef.current = null
  }, [])

  const syncPlaybackRate = useCallback((isSlow: boolean) => {
    slowRef.current = isSlow
    if (audioRef.current) {
      audioRef.current.playbackRate = isSlow ? 0.75 : 1
    }
  }, [])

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
      stopAudio()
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
    [ttsAvailable, stopAudio, hasAudioClips, getOrCreateAudio, clearGuardTimer, speechSupported, speakWithWebSpeech],
  )

  const resumeAudio = useCallback(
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

  const toggleTts = useCallback(
    (activeSeg: ExplainerSegment) => {
      const next = !ttsRef.current
      ttsRef.current = next
      setTtsEnabled(next)
      if (next) {
        lastSpokenSegRef.current = activeSeg.id
        speakSegment(activeSeg)
      } else {
        lastSpokenSegRef.current = null
        setAudioNotice(null)
        stopAudio()
      }
    },
    [speakSegment, stopAudio],
  )

  return {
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
  }
}
