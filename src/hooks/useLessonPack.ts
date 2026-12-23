import { useCallback, useEffect, useState, type RefObject } from 'react'
import { loadLessonPack } from '../engine/offline.ts'
import type { LessonId, LessonPack, PageRoute } from '../types/domain.ts'

interface LoadState {
  forKey: string | null
  lesson: LessonPack | null
  error: string | null
  source: 'network' | 'cache' | null
}

interface UseLessonPackOptions {
  route: PageRoute
  activeLessonId: LessonId
  isOnline: boolean
  loadNonce: number
  pendingRefIndexRef: RefObject<number | null>
  onResolveRefIndex: (index: number) => void
}

export function useLessonPack({
  route,
  activeLessonId,
  isOnline,
  loadNonce,
  pendingRefIndexRef,
  onResolveRefIndex,
}: UseLessonPackOptions) {
  const [loadState, setLoadState] = useState<LoadState>({
    forKey: null,
    lesson: null,
    error: null,
    source: null,
  })

  const requestKey = `${activeLessonId}:${isOnline ? 1 : 0}:${loadNonce}`
  const loadedLesson = loadState.lesson
  const lessonLoading = (route === 'learn' || route === 'snow') && loadState.forKey !== requestKey
  const lessonLoadError = loadState.forKey === requestKey ? loadState.error : null
  const lessonLoadSource = loadState.lesson?.id === activeLessonId ? loadState.source : null

  useEffect(() => {
    if (route !== 'learn' && route !== 'snow') return
    let cancelled = false

    loadLessonPack(activeLessonId, isOnline).then((res) => {
      if (cancelled) return
      if (res.status === 'ok') {
        setLoadState({ forKey: requestKey, lesson: res.lesson, error: null, source: res.source })
        if (route === 'learn' && pendingRefIndexRef.current !== null) {
          const idx = pendingRefIndexRef.current
          pendingRefIndexRef.current = null
          if (res.lesson.references[idx]) {
            onResolveRefIndex(idx)
          }
        }
      } else {
        setLoadState({ forKey: requestKey, lesson: null, error: res.reason, source: null })
        pendingRefIndexRef.current = null
      }
    })

    return () => {
      cancelled = true
    }
  }, [route, activeLessonId, isOnline, loadNonce, requestKey, pendingRefIndexRef, onResolveRefIndex])

  const resetLoadState = useCallback(() => {
    pendingRefIndexRef.current = null
    setLoadState({ forKey: null, lesson: null, error: null, source: null })
  }, [pendingRefIndexRef])

  return {
    loadedLesson,
    lessonLoading,
    lessonLoadError,
    lessonLoadSource,
    resetLoadState,
  }
}
