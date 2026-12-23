import { useCallback, useEffect, useMemo, useState } from 'react'
import { PUBLISHED_LESSON_IDS, type LessonId, type PageRoute } from '../types/domain.ts'

export interface ParsedHash {
  route: PageRoute
  lessonId: LessonId | null
  refIndex: number | null
}

function isPublishedId(val: string | undefined): val is LessonId {
  return Boolean(val && (PUBLISHED_LESSON_IDS as readonly string[]).includes(val))
}

export function parseHash(hash: string): ParsedHash {
  const raw = hash.replace(/^#\/?/, '').trim()
  if (!raw) return { route: 'home', lessonId: null, refIndex: null }

  const [pathPart, queryPart] = raw.split('?')
  const [seg, id] = pathPart.split('/')

  let refIndex: number | null = null
  if (queryPart) {
    const params = new URLSearchParams(queryPart)
    const rawRef = params.get('ref')
    if (rawRef !== null && /^\d+$/.test(rawRef)) {
      refIndex = Number.parseInt(rawRef, 10)
    }
  }

  if (seg === 'learn') {
    return { route: 'learn', lessonId: isPublishedId(id) ? id : null, refIndex }
  }
  if (seg === 'snow') {
    return { route: 'snow', lessonId: isPublishedId(id) ? id : null, refIndex: null }
  }
  if (seg === 'log') {
    return { route: 'log', lessonId: null, refIndex: null }
  }
  return { route: 'home', lessonId: null, refIndex: null }
}

export function buildHash(route: PageRoute, lessonId?: LessonId | null): string {
  if (route === 'home') return '#/'
  if (route === 'log') return '#/log'
  return `#/${route}/${lessonId ?? 'D2'}`
}

export function useHashRoute(
  fallbackLessonId: LessonId,
  onHashNavigate?: (parsed: { route: PageRoute; lessonId: LessonId; refIndex: number | null }) => void,
) {
  const initialNav = useMemo(() => {
    const parsed = parseHash(typeof window === 'undefined' ? '' : window.location.hash)
    return {
      route: parsed.route,
      lessonId: parsed.lessonId ?? fallbackLessonId,
      refIndex: parsed.refIndex,
    }
  }, [fallbackLessonId])

  const [route, setRoute] = useState<PageRoute>(initialNav.route)
  const [activeLessonId, setActiveLessonId] = useState<LessonId>(initialNav.lessonId)

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash(window.location.hash)
      const nextLessonId = parsed.lessonId ?? fallbackLessonId
      setRoute(parsed.route)
      setActiveLessonId(nextLessonId)
      onHashNavigate?.({ route: parsed.route, lessonId: nextLessonId, refIndex: parsed.refIndex })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [fallbackLessonId, onHashNavigate])

  const syncHash = useCallback((nextRoute: PageRoute, targetLesson: LessonId) => {
    setRoute(nextRoute)
    setActiveLessonId(targetLesson)
    const nextHash = buildHash(nextRoute, targetLesson)
    if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
      window.location.hash = nextHash
    }
  }, [])

  return {
    initialRoute: initialNav.route,
    initialRefIndex: initialNav.refIndex,
    route,
    activeLessonId,
    setRoute,
    setActiveLessonId,
    syncHash,
  }
}
